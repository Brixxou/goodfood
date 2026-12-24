import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Configuration:
    database_url: str
    rabbitmq_url: str
    cles_url: str
    """Adresse des clés publiques de auth."""
    cartes_url: str
    """Géoplateforme de l'IGN : recherche d'adresse et itinéraire, sans clé d'accès."""


def lire_configuration() -> Configuration:
    return Configuration(
        database_url=_obligatoire("DATABASE_URL"),
        rabbitmq_url=_obligatoire("RABBITMQ_URL"),
        cles_url=_obligatoire("AUTH_JWKS_URL"),
        cartes_url=os.environ.get("CARTES_URL", "https://data.geopf.fr"),
    )


def _obligatoire(nom: str) -> str:
    valeur = os.environ.get(nom)
    if not valeur:
        raise RuntimeError(f"La variable {nom} est obligatoire.")
    return valeur
