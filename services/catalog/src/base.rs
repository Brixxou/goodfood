//! Les requêtes SQL. Les valeurs passent toujours par `bind`, jamais dans le texte de la requête.

use sqlx::{PgPool, Result};
use uuid::Uuid;

use crate::modeles::{Plat, Restaurant};

pub async fn restaurants(
    base: &PgPool,
    ville: Option<&str>,
    limite: i64,
    decalage: i64,
) -> Result<Vec<Restaurant>> {
    sqlx::query_as(
        "SELECT * FROM restaurants
         WHERE $1::text IS NULL OR lower(city) = lower($1)
         ORDER BY name, id LIMIT $2 OFFSET $3",
    )
    .bind(ville)
    .bind(limite)
    .bind(decalage)
    .fetch_all(base)
    .await
}

pub async fn nombre_de_restaurants(base: &PgPool, ville: Option<&str>) -> Result<i64> {
    sqlx::query_scalar("SELECT count(*) FROM restaurants WHERE $1::text IS NULL OR lower(city) = lower($1)")
        .bind(ville)
        .fetch_one(base)
        .await
}

pub async fn restaurant(base: &PgPool, id: Uuid) -> Result<Option<Restaurant>> {
    sqlx::query_as("SELECT * FROM restaurants WHERE id = $1").bind(id).fetch_optional(base).await
}

pub async fn plats(base: &PgPool, restaurant: Uuid) -> Result<Vec<Plat>> {
    sqlx::query_as("SELECT * FROM dishes WHERE restaurant_id = $1 ORDER BY position, id")
        .bind(restaurant)
        .fetch_all(base)
        .await
}

pub async fn verifier(base: &PgPool) -> Result<()> {
    sqlx::query("SELECT 1").execute(base).await?;
    Ok(())
}
