from uuid import UUID

from fastapi import APIRouter, Request

from .courses import Courses
from .jetons import LivreurConnecte
from .modeles import Course, Itineraire

# exclude_none : un champ facultatif absent n'est pas envoyé, comme le veut le contrat.
routes = APIRouter(prefix="/deliveries")


def _courses(requete: Request) -> Courses:
    courses: Courses = requete.app.state.courses
    return courses


@routes.get("/available", response_model_exclude_none=True)
async def lister_disponibles(requete: Request, livreur: LivreurConnecte) -> list[Course]:
    return await _courses(requete).lister_disponibles()


@routes.get("/mine", response_model_exclude_none=True)
async def lister_mes_courses(requete: Request, livreur: LivreurConnecte) -> list[Course]:
    return await _courses(requete).lister_en_cours(livreur.id)


@routes.post("/{id_}/accept", response_model_exclude_none=True)
async def accepter(requete: Request, livreur: LivreurConnecte, id_: UUID) -> Course:
    return await _courses(requete).accepter(livreur.id, id_)


@routes.post("/{id_}/pickup", response_model_exclude_none=True)
async def recuperer(requete: Request, livreur: LivreurConnecte, id_: UUID) -> Course:
    return await _courses(requete).recuperer(livreur.id, id_)


@routes.post("/{id_}/complete", response_model_exclude_none=True)
async def deposer(requete: Request, livreur: LivreurConnecte, id_: UUID) -> Course:
    return await _courses(requete).deposer(livreur.id, id_)


@routes.get("/{id_}/route")
async def lire_itineraire(requete: Request, livreur: LivreurConnecte, id_: UUID) -> Itineraire:
    return await _courses(requete).lire_itineraire(livreur.id, id_)


# Routes appelées par Kubernetes et Docker. La passerelle ne les publie pas.
sante = APIRouter(prefix="/health")


@sante.get("/live")
async def est_vivant() -> dict[str, str]:
    return {"status": "ok"}


@sante.get("/ready")
async def est_pret(requete: Request) -> dict[str, str]:
    await requete.app.state.base.lire("SELECT 1")
    return {"status": "ok"}
