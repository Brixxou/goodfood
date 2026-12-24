//! Ce que le service renvoie, avec les noms de champs du contrat.

use serde::Serialize;
use sqlx::FromRow;
use uuid::Uuid;

#[derive(Serialize)]
pub struct PageRestaurants {
    pub items: Vec<Restaurant>,
    pub total: i64,
}

#[derive(Serialize)]
pub struct RestaurantEtMenu {
    pub restaurant: Restaurant,
    pub dishes: Vec<Plat>,
}

#[derive(Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Restaurant {
    pub id: Uuid,
    pub name: String,
    #[sqlx(flatten)]
    pub address: Adresse,
    #[sqlx(flatten)]
    pub position: Position,
    pub open: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}

#[derive(Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Adresse {
    pub street: String,
    pub postal_code: String,
    pub city: String,
}

#[derive(Serialize, FromRow)]
pub struct Position {
    pub lat: f64,
    pub lng: f64,
}

#[derive(Serialize, FromRow)]
#[serde(rename_all = "camelCase")]
pub struct Plat {
    pub id: Uuid,
    pub name: String,
    pub description: String,
    pub category: String,
    pub price_cents: i32,
    pub available: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub image_url: Option<String>,
}
