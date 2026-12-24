//! Les erreurs du service et leur traduction en réponse HTTP.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;

#[derive(Debug)]
pub enum Erreur {
    Invalide(&'static str),
    Introuvable,
    Base(sqlx::Error),
}

/// Permet d'écrire `?` après une requête SQL.
impl From<sqlx::Error> for Erreur {
    fn from(erreur: sqlx::Error) -> Self {
        Erreur::Base(erreur)
    }
}

#[derive(Serialize)]
struct Corps {
    code: &'static str,
    message: &'static str,
}

impl IntoResponse for Erreur {
    fn into_response(self) -> Response {
        let (statut, code, message) = match self {
            Erreur::Invalide(message) => (StatusCode::BAD_REQUEST, "REQUETE_INVALIDE", message),
            Erreur::Introuvable => (StatusCode::NOT_FOUND, "INTROUVABLE", "Ce restaurant n'existe pas."),
            Erreur::Base(erreur) => {
                // Le détail reste dans les journaux, le client n'en a pas besoin.
                tracing::error!("base de données : {erreur}");
                (
                    StatusCode::SERVICE_UNAVAILABLE,
                    "INDISPONIBLE",
                    "Le catalogue est momentanément indisponible.",
                )
            }
        };
        (statut, Json(Corps { code, message })).into_response()
    }
}
