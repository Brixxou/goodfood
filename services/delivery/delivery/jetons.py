import logging
import time
from dataclasses import dataclass
from typing import Annotated, Any
from uuid import UUID

import httpx
import jwt
from fastapi import Depends, Request

from .erreurs import indisponible, interdit, non_connecte

journal = logging.getLogger("delivery.jetons")
PAUSE = 30


@dataclass(frozen=True)
class Livreur:
    id: UUID


class Jetons:
    """Vérifie les jetons avec la clé publique de auth, sans appeler auth à chaque requête.

    Les clés restent en mémoire : auth peut tomber sans bloquer les livreurs déjà connectés.
    """

    def __init__(self, cles_url: str, http: httpx.AsyncClient) -> None:
        self._url = cles_url
        self._http = http
        self._cles: dict[str, jwt.PyJWK] = {}
        self._derniere_lecture = float(-PAUSE)

    async def verifier(self, jeton: str) -> dict[str, Any]:
        try:
            cle = await self._cle(jwt.get_unverified_header(jeton).get("kid", ""))
            contenu: dict[str, Any] = jwt.decode(
                jeton,
                cle,
                algorithms=["ES256"],
                issuer="goodfood-auth",
                audience="goodfood",
                options={"require": ["sub", "exp", "role"]},
            )
            return contenu
        except jwt.PyJWTError as erreur:
            raise non_connecte() from erreur

    async def _cle(self, kid: str) -> jwt.PyJWK:
        # Une clé inconnue déclenche une nouvelle lecture, au plus toutes les 30 secondes :
        # de faux jetons ne doivent pas servir à surcharger auth.
        if kid not in self._cles and time.monotonic() - self._derniere_lecture >= PAUSE:
            try:
                reponse = (await self._http.get(self._url, timeout=3)).raise_for_status()
                self._cles = {
                    cle.key_id: cle for cle in jwt.PyJWKSet.from_dict(reponse.json()).keys if cle.key_id
                }
            except (httpx.HTTPError, ValueError, jwt.PyJWTError) as erreur:
                journal.error("clés de auth illisibles : %r", erreur)
                raise indisponible() from erreur
            self._derniere_lecture = time.monotonic()
        if kid not in self._cles:
            raise non_connecte()
        return self._cles[kid]


async def _livreur_connecte(requete: Request) -> Livreur:
    type_, _, jeton = requete.headers.get("authorization", "").partition(" ")
    if type_.lower() != "bearer" or not jeton:
        raise non_connecte()
    jetons: Jetons = requete.app.state.jetons
    contenu = await jetons.verifier(jeton)
    if contenu["role"] != "livreur":
        raise interdit()
    return Livreur(UUID(contenu["sub"]))


LivreurConnecte = Annotated[Livreur, Depends(_livreur_connecte)]
