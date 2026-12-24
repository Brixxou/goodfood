//! Service catalog : restaurants et menus, en lecture seule.
//! Le contrat public est dans `contrats/catalog.yaml`.

mod base;
mod erreur;
mod modeles;

use axum::extract::rejection::{PathRejection, QueryRejection};
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use axum::routing::get;
use axum::{Json, Router};
use serde::Deserialize;
use sqlx::PgPool;
use tower_http::trace::TraceLayer;
use uuid::Uuid;

use erreur::Erreur;
use modeles::{PageRestaurants, RestaurantEtMenu};

/// Assemble les adresses du service. Séparé de `main` pour que les tests l'appellent directement.
pub fn routes(base: PgPool) -> Router {
    Router::new()
        .route("/catalog/restaurants", get(lister_restaurants))
        .route("/catalog/restaurants/{id}", get(lire_restaurant))
        .layer(TraceLayer::new_for_http())
        // Ajoutées après les traces : Kubernetes les appelle sans arrêt et remplirait les journaux.
        .route("/health/live", get(StatusCode::OK))
        .route("/health/ready", get(est_pret))
        .fallback(|| async { Erreur::Introuvable })
        .with_state(base)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Filtres {
    city: Option<String>,
    page: Option<u32>,
    page_size: Option<u32>,
}

impl Filtres {
    /// Rend la limite et le décalage SQL, ou une erreur si la page demandée n'est pas valable.
    fn limites(&self) -> Result<(i64, i64), Erreur> {
        let page = i64::from(self.page.unwrap_or(1));
        let taille = i64::from(self.page_size.unwrap_or(20));

        if page < 1 {
            return Err(Erreur::Invalide("Le numéro de page commence à 1."));
        }
        if !(1..=50).contains(&taille) {
            return Err(Erreur::Invalide("Une page contient entre 1 et 50 restaurants."));
        }
        Ok((taille, (page - 1) * taille))
    }

    fn ville(&self) -> Result<Option<&str>, Erreur> {
        match self.city.as_deref() {
            Some(ville) if ville.chars().count() > 100 => {
                Err(Erreur::Invalide("Le nom de la ville est trop long."))
            }
            // PostgreSQL refuse ce caractère dans un texte.
            Some(ville) if ville.contains('\0') => {
                Err(Erreur::Invalide("Le nom de la ville n'est pas valide."))
            }
            ville => Ok(ville),
        }
    }
}

async fn lister_restaurants(
    State(base): State<PgPool>,
    filtres: Result<Query<Filtres>, QueryRejection>,
) -> Result<Json<PageRestaurants>, Erreur> {
    let Query(filtres) =
        filtres.map_err(|_| Erreur::Invalide("Les paramètres de recherche ne sont pas valides."))?;
    let (limite, decalage) = filtres.limites()?;
    let ville = filtres.ville()?;

    Ok(Json(PageRestaurants {
        items: base::restaurants(&base, ville, limite, decalage).await?,
        total: base::nombre_de_restaurants(&base, ville).await?,
    }))
}

async fn lire_restaurant(
    State(base): State<PgPool>,
    id: Result<Path<Uuid>, PathRejection>,
) -> Result<Json<RestaurantEtMenu>, Erreur> {
    // Un identifiant mal formé ne correspond à aucun restaurant.
    let Path(id) = id.map_err(|_| Erreur::Introuvable)?;
    let restaurant = base::restaurant(&base, id).await?.ok_or(Erreur::Introuvable)?;
    let dishes = base::plats(&base, id).await?;
    Ok(Json(RestaurantEtMenu { restaurant, dishes }))
}

/// Dit à Kubernetes si ce pod peut recevoir des clients.
async fn est_pret(State(base): State<PgPool>) -> Result<StatusCode, Erreur> {
    base::verifier(&base).await?;
    Ok(StatusCode::OK)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn filtres(page: Option<u32>, page_size: Option<u32>) -> Filtres {
        Filtres { city: None, page, page_size }
    }

    #[test]
    fn la_premiere_page_contient_20_restaurants_par_defaut() {
        assert_eq!(filtres(None, None).limites().unwrap(), (20, 0));
    }

    #[test]
    fn la_troisieme_page_saute_les_deux_premieres() {
        assert_eq!(filtres(Some(3), Some(10)).limites().unwrap(), (10, 20));
    }

    #[test]
    fn la_plus_grande_page_possible_ne_deborde_pas() {
        assert!(filtres(Some(u32::MAX), Some(50)).limites().is_ok());
    }

    #[test]
    fn les_pages_hors_limites_sont_refusees() {
        assert!(filtres(Some(0), None).limites().is_err());
        assert!(filtres(None, Some(0)).limites().is_err());
        assert!(filtres(None, Some(51)).limites().is_err());
    }

    #[test]
    fn une_ville_trop_longue_est_refusee() {
        let trop_long = Filtres { city: Some("a".repeat(101)), page: None, page_size: None };
        assert!(trop_long.ville().is_err());
    }
}
