import logging
from math import asin, cos, radians, sin, sqrt
from typing import Any

import httpx

from .erreurs import Erreur, indisponible
from .modeles import Adresse, Itineraire, Position

journal = logging.getLogger("delivery.itineraires")

# Pour la réponse de secours : 20 km/h de moyenne en ville.
METRES_PAR_SECONDE = 20 / 3.6
# L'IGN rend toujours l'adresse la plus proche, même pour une rue inventée. Mesuré sur de vraies
# adresses mal tapées (0,51 et plus) et sur des fausses (0,36 à 0,56) : mieux vaut ne rien rendre
# que d'envoyer le livreur ailleurs, mais une fausse adresse peut encore passer entre 0,5 et 0,6.
SCORE_MINIMUM = 0.5


class Itineraires:
    """Demande le trajet à la Géoplateforme de l'IGN.

    Elle ne reçoit que l'adresse et les positions, jamais le nom du client.
    """

    def __init__(self, url: str, http: httpx.AsyncClient) -> None:
        self._url = url
        self._http = http

    async def calculer(self, depart: Position, adresse: Adresse) -> Itineraire:
        arrivee = await self._situer(adresse)
        try:
            reponse = await self._lire(
                "/navigation/itineraire",
                resource="bdtopo-osrm",
                profile="car",
                optimization="fastest",
                start=f"{depart.lng},{depart.lat}",
                end=f"{arrivee.lng},{arrivee.lat}",
                geometryFormat="geojson",
                getSteps="false",
                distanceUnit="meter",
                timeUnit="second",
            )
            return Itineraire(
                points=[Position(lat=lat, lng=lng) for lng, lat, *_ in reponse["geometry"]["coordinates"]],
                distanceMeters=round(reponse["distance"]),
                durationSeconds=round(reponse["duration"]),
                source="fournisseur",
            )
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as erreur:
            journal.warning("itinéraire de secours : %r", erreur)
            return _ligne_droite(depart, arrivee)

    async def _situer(self, adresse: Adresse) -> Position:
        """Trouve la position d'une adresse. Sans elle, aucun trajet n'est possible, même en ligne droite."""
        try:
            reponse = await self._lire(
                "/geocodage/search",
                q=f"{adresse.street} {adresse.city}",
                postcode=adresse.postalCode,
                limit="1",
            )
            for trouvee in reponse["features"]:
                precision = trouvee["properties"]
                # Une ville entière (type municipality) n'est pas une adresse de livraison.
                if precision["type"] in ("housenumber", "street") and precision["score"] >= SCORE_MINIMUM:
                    lng, lat = trouvee["geometry"]["coordinates"]
                    return Position(lat=lat, lng=lng)
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as erreur:
            journal.error("recherche d'adresse impossible : %r", erreur)
            raise indisponible() from erreur
        raise Erreur(404, "ADRESSE_INTROUVABLE", "Cette adresse est introuvable sur la carte.")

    async def _lire(self, chemin: str, **parametres: str) -> Any:
        reponse = await self._http.get(self._url + chemin, params=parametres, timeout=4)
        return reponse.raise_for_status().json()


def _ligne_droite(depart: Position, arrivee: Position) -> Itineraire:
    lat1, lng1, lat2, lng2 = map(radians, (depart.lat, depart.lng, arrivee.lat, arrivee.lng))
    a = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lng2 - lng1) / 2) ** 2
    metres = 2 * 6_371_000 * asin(sqrt(a))
    return Itineraire(
        points=[depart, arrivee],
        distanceMeters=round(metres),
        durationSeconds=round(metres / METRES_PAR_SECONDE),
        source="secours",
    )
