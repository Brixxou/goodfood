import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

journal = logging.getLogger("delivery.erreurs")


class Erreur(Exception):
    """Une erreur prévue, avec le code et le message définis par contrats/commun.yaml."""

    def __init__(self, statut: int, code: str, message: str) -> None:
        super().__init__(message)
        self.statut = statut
        self.code = code
        self.message = message


def non_connecte() -> Erreur:
    return Erreur(401, "NON_CONNECTE", "Connectez-vous pour continuer.")


def interdit() -> Erreur:
    return Erreur(403, "INTERDIT", "Votre compte ne permet pas cette action.")


def introuvable() -> Erreur:
    return Erreur(404, "INTROUVABLE", "Cette page n'existe pas.")


def indisponible() -> Erreur:
    return Erreur(503, "INDISPONIBLE", "Le service est momentanément indisponible.")


def installer(app: FastAPI) -> None:
    """Donne la même forme à toutes les réponses d'erreur et garde les détails dans les journaux."""

    @app.exception_handler(Erreur)
    async def prevue(_: Request, erreur: Erreur) -> JSONResponse:
        return _reponse(erreur)

    # Le seul paramètre des routes est l'identifiant : mal formé, il ne désigne rien.
    @app.exception_handler(RequestValidationError)
    async def identifiant_invalide(_: Request, __: RequestValidationError) -> JSONResponse:
        return _reponse(introuvable())

    @app.exception_handler(HTTPException)
    async def de_fastapi(_: Request, erreur: HTTPException) -> JSONResponse:
        if erreur.status_code == 404:
            return _reponse(introuvable())
        return _reponse(Erreur(erreur.status_code, "REQUETE_INVALIDE", "La requête n'est pas valide."))

    @app.exception_handler(Exception)
    async def imprevue(_: Request, __: Exception) -> JSONResponse:
        # Starlette écrit déjà la trace complète dans le journal.
        return _reponse(Erreur(500, "ERREUR_INTERNE", "Une erreur est survenue."))


def _reponse(erreur: Erreur) -> JSONResponse:
    return JSONResponse({"code": erreur.code, "message": erreur.message}, erreur.statut)
