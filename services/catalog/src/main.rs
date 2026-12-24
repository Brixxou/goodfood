//! Point d'entrée : lit la configuration, prépare la base, puis écoute.

use std::env;
use std::time::Duration;

use sqlx::postgres::PgPoolOptions;
use tokio::net::TcpListener;
use tokio::signal;
use tracing::info;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let niveau = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt().with_env_filter(niveau).init();

    let url = env::var("DATABASE_URL").map_err(|_| "la variable DATABASE_URL est obligatoire")?;
    let port = env::var("PORT").unwrap_or_else(|_| "3000".to_string());

    // Peu de connexions par pod : avec 10 pods, PostgreSQL en reçoit 50 sur ses 100 par défaut.
    let base =
        PgPoolOptions::new().max_connections(5).acquire_timeout(Duration::from_secs(3)).connect(&url).await?;

    // Plusieurs pods peuvent démarrer ensemble : sqlx pose un verrou, un seul migre.
    sqlx::migrate!().run(&base).await?;

    let ecoute = TcpListener::bind(format!("0.0.0.0:{port}")).await?;
    info!("catalog écoute sur le port {port}");
    axum::serve(ecoute, catalog::routes(base)).with_graceful_shutdown(arret()).await?;
    Ok(())
}

/// Attend Ctrl+C ou le signal envoyé par Kubernetes quand il retire un pod.
/// Les requêtes en cours se terminent avant l'arrêt.
async fn arret() {
    let ctrl_c = async { signal::ctrl_c().await.expect("écoute de Ctrl+C") };

    #[cfg(unix)]
    let fin = async {
        signal::unix::signal(signal::unix::SignalKind::terminate()).expect("écoute de SIGTERM").recv().await;
    };
    #[cfg(not(unix))]
    let fin = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {}
        _ = fin => {}
    }
}
