//! Tests du service avec une vraie base. DATABASE_URL doit pointer sur une base de test
//! ou sur l'environnement local : le service ne fait que lire, ses données ne bougent pas.

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::Value;
use sqlx::PgPool;
use sqlx::postgres::PgPoolOptions;
use tower::ServiceExt;

async fn base() -> PgPool {
    let url = std::env::var("DATABASE_URL").expect("DATABASE_URL est nécessaire pour ces tests");
    let base = PgPool::connect(&url).await.expect("connexion à la base");
    sqlx::migrate!().run(&base).await.expect("migrations");
    base
}

async fn appeler(base: PgPool, adresse: &str) -> (StatusCode, Value) {
    let requete = Request::get(adresse).body(Body::empty()).unwrap();
    let reponse = catalog::routes(base).oneshot(requete).await.unwrap();
    let statut = reponse.status();
    let corps = reponse.into_body().collect().await.unwrap().to_bytes();
    (statut, serde_json::from_slice(&corps).unwrap_or(Value::Null))
}

#[tokio::test]
async fn liste_les_150_restaurants_par_pages() {
    let base = base().await;
    let (statut, page1) = appeler(base.clone(), "/catalog/restaurants?pageSize=50").await;
    assert_eq!(statut, StatusCode::OK);
    assert_eq!(page1["total"], 150);
    assert_eq!(page1["items"].as_array().unwrap().len(), 50);

    let (_, page2) = appeler(base.clone(), "/catalog/restaurants?pageSize=50&page=2").await;
    assert_ne!(page1["items"][0]["id"], page2["items"][0]["id"]);

    let (statut, vide) = appeler(base, "/catalog/restaurants?page=4000000000").await;
    assert_eq!(statut, StatusCode::OK);
    assert_eq!(vide["items"].as_array().unwrap().len(), 0);
    assert_eq!(vide["total"], 150);
}

#[tokio::test]
async fn filtre_par_ville_sans_tenir_compte_des_majuscules() {
    let (_, corps) = appeler(base().await, "/catalog/restaurants?city=lyon").await;
    assert_eq!(corps["total"], 5);
    for restaurant in corps["items"].as_array().unwrap() {
        assert_eq!(restaurant["address"]["city"], "Lyon");
    }
}

#[tokio::test]
async fn rend_un_restaurant_avec_son_menu() {
    let base = base().await;
    let (_, liste) = appeler(base.clone(), "/catalog/restaurants?city=Paris").await;
    let id = liste["items"][0]["id"].as_str().unwrap();

    let (statut, corps) = appeler(base, &format!("/catalog/restaurants/{id}")).await;
    assert_eq!(statut, StatusCode::OK);
    assert_eq!(corps["restaurant"]["id"], id);
    assert_eq!(corps["dishes"].as_array().unwrap().len(), 12);
    assert_eq!(corps["dishes"][2]["name"], "Burger maison");
    assert_eq!(corps["dishes"][2]["priceCents"], 1450);
}

#[tokio::test]
async fn refuse_les_demandes_invalides_avec_un_message() {
    let base = base().await;
    for adresse in [
        "/catalog/restaurants?page=0",
        "/catalog/restaurants?pageSize=51",
        "/catalog/restaurants?page=abc",
        "/catalog/restaurants?page=-1",
        "/catalog/restaurants?city=%00",
    ] {
        let (statut, corps) = appeler(base.clone(), adresse).await;
        assert_eq!(statut, StatusCode::BAD_REQUEST, "{adresse}");
        assert_eq!(corps["code"], "REQUETE_INVALIDE", "{adresse}");
    }
}

#[tokio::test]
async fn un_restaurant_inconnu_ou_mal_ecrit_est_introuvable() {
    let base = base().await;
    for id in ["00000000-0000-4000-8000-000000000000", "abc"] {
        let (statut, corps) = appeler(base.clone(), &format!("/catalog/restaurants/{id}")).await;
        assert_eq!(statut, StatusCode::NOT_FOUND);
        assert_eq!(corps["code"], "INTROUVABLE");
    }
}

#[tokio::test]
async fn sans_base_le_service_vit_mais_n_est_pas_pret() {
    let coupee = PgPoolOptions::new()
        .acquire_timeout(std::time::Duration::from_millis(200))
        .connect_lazy("postgres://personne@127.0.0.1:1/rien")
        .unwrap();
    assert_eq!(appeler(coupee.clone(), "/health/live").await.0, StatusCode::OK);
    assert_eq!(appeler(coupee.clone(), "/health/ready").await.0, StatusCode::SERVICE_UNAVAILABLE);

    let (statut, corps) = appeler(coupee, "/catalog/restaurants").await;
    assert_eq!(statut, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(corps["code"], "INDISPONIBLE");
}
