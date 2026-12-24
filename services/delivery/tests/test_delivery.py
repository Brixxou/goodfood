"""Tests de l'application complète, avec PostgreSQL et RabbitMQ : node infra/tests.mjs delivery

auth et le fournisseur de cartes sont remplacés par un petit serveur.
"""

import asyncio
import json
import os
import threading
import time
from collections.abc import AsyncIterator, Awaitable, Callable, Iterator
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import aio_pika
import httpx
import jwt
import pytest
import yaml
from aio_pika.abc import AbstractExchange
from cryptography.hazmat.primitives.asymmetric import ec
from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

from delivery.app import creer_application
from delivery.configuration import Configuration

Json = Any
CLE = ec.generate_private_key(ec.SECP256R1())
CONTRATS = Path(__file__).parents[3] / "contrats"
PARIS = {"lat": 48.8566, "lng": 2.3522}


class Fournisseur:
    """Les réponses du faux serveur, modifiables par chaque test."""

    adresses: list[Json]
    recherche_en_panne = False
    itineraire_en_panne = False
    demandes: list[dict[str, list[str]]]


class FauxServeur(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        url = urlparse(self.path)
        if url.path == "/cles":
            cle = json.loads(jwt.algorithms.ECAlgorithm.to_jwk(CLE.public_key()))
            self._repondre(200, {"keys": [{**cle, "kid": "test", "alg": "ES256"}]})
            return
        Fournisseur.demandes.append(parse_qs(url.query))
        if url.path == "/geocodage/search":
            point = {"type": "Point", "coordinates": [2.3601, 48.8559]}
            trouvees = [{"geometry": point, "properties": a} for a in Fournisseur.adresses]
            self._repondre(503 if Fournisseur.recherche_en_panne else 200, {"features": trouvees})
        else:
            trace = [[2.3522, 48.8566], [2.355, 48.856], [2.3601, 48.8559]]
            trajet: Json = {"distance": 812.4, "duration": 190.6, "geometry": {"coordinates": trace}}
            self._repondre(503 if Fournisseur.itineraire_en_panne else 200, trajet)

    def _repondre(self, statut: int, corps: Json) -> None:
        self.send_response(statut)
        self.send_header("content-type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(corps).encode())

    def log_message(self, *_: Any) -> None:
        pass


@pytest.fixture(scope="session")
def faux_serveur() -> Iterator[str]:
    serveur = ThreadingHTTPServer(("127.0.0.1", 0), FauxServeur)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{serveur.server_port}"
    serveur.shutdown()


@pytest.fixture(autouse=True)
def fournisseur_en_marche() -> None:
    Fournisseur.adresses = [{"type": "housenumber", "score": 0.97}]
    Fournisseur.recherche_en_panne = Fournisseur.itineraire_en_panne = False
    Fournisseur.demandes = []


@pytest.fixture(scope="session")
async def api(faux_serveur: str) -> AsyncIterator[httpx.AsyncClient]:
    app = creer_application(
        Configuration(
            database_url=os.environ["DATABASE_URL"],
            rabbitmq_url=os.environ["RABBITMQ_URL"],
            cles_url=f"{faux_serveur}/cles",
            cartes_url=faux_serveur,
        )
    )
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="http://delivery") as client,
    ):
        yield client


class Rabbit:
    def __init__(self, echange: AbstractExchange, recus: list[Json]) -> None:
        self._echange = echange
        self.recus = recus

    async def publier(self, type_: str, donnees: Json, id_: str | None = None) -> None:
        evenement = {
            "id": id_ or str(uuid4()),
            "type": type_,
            "occurredAt": "2026-12-24T12:00:00.000Z",
            "data": donnees,
        }
        verifier_contrat(evenement)
        await self.publier_brut(type_, json.dumps(evenement).encode())

    async def publier_brut(self, type_: str, corps: bytes) -> None:
        await self._echange.publish(aio_pika.Message(corps), type_)

    def pour(self, commande: str) -> list[Json]:
        return [e for e in self.recus if e["data"]["orderId"] == commande]


@pytest.fixture(scope="session")
async def rabbit(api: httpx.AsyncClient) -> AsyncIterator[Rabbit]:
    async with await aio_pika.connect(os.environ["RABBITMQ_URL"]) as connexion:
        canal = await connexion.channel()
        echange = await canal.declare_exchange("goodfood", aio_pika.ExchangeType.TOPIC, durable=True)
        # La file du service doit exister avant le premier événement publié.
        await jusqua(lambda: _file_existe(connexion), "file delivery.commandes")
        file = await canal.declare_queue(exclusive=True)
        await file.bind(echange, "delivery.*")
        recus: list[Json] = []

        async def garder(message: aio_pika.abc.AbstractIncomingMessage) -> None:
            recus.append(json.loads(message.body))

        await file.consume(garder, no_ack=True)
        yield Rabbit(echange, recus)


async def _file_existe(connexion: aio_pika.abc.AbstractConnection) -> bool:
    canal = await connexion.channel()
    try:
        file = await canal.declare_queue("delivery.commandes", passive=True)
        return file.declaration_result.consumer_count == 1
    except aio_pika.exceptions.ChannelClosed:
        return False


async def jusqua(condition: Callable[[], Awaitable[Any]], quoi: str) -> Any:
    for _ in range(60):
        if resultat := await condition():
            return resultat
        await asyncio.sleep(0.1)
    pytest.fail(f"pas arrivé en 6 secondes : {quoi}")


def jeton(
    role: str = "livreur", cle: ec.EllipticCurvePrivateKey = CLE, kid: str = "test", **plus: Any
) -> dict[str, str]:
    contenu = {
        "sub": str(uuid4()),
        "role": role,
        "name": "Sacha Petit",
        "iss": "goodfood-auth",
        "aud": "goodfood",
        "exp": time.time() + 3600,
        **plus,
    }
    return {"authorization": f"Bearer {jwt.encode(contenu, cle, 'ES256', {'kid': kid})}"}


def paiement(commande: str) -> Json:
    return {
        "orderId": commande,
        "customerName": "Camille Martin",
        "restaurant": {
            "id": str(uuid4()),
            "name": "GoodFood Paris Centre",
            "address": {"street": "1 place du Marché", "postalCode": "75001", "city": "Paris"},
            "position": PARIS,
        },
        "deliveryAddress": {"street": "10 rue de Rivoli", "postalCode": "75004", "city": "Paris"},
    }


async def trouver(api: httpx.AsyncClient, commande: str) -> Json | None:
    courses = (await api.get("/deliveries/available", headers=jeton())).json()
    return next((c for c in courses if c["orderId"] == commande), None)


async def course_disponible(api: httpx.AsyncClient, rabbit: Rabbit) -> Json:
    commande = str(uuid4())
    await rabbit.publier("payment.succeeded", paiement(commande))
    await rabbit.publier("order.ready", {"orderId": commande})
    return await jusqua(lambda: trouver(api, commande), "course disponible")


async def test_la_course_apparait_quand_la_commande_est_prete(api: httpx.AsyncClient, rabbit: Rabbit) -> None:
    commande, id_ = str(uuid4()), str(uuid4())
    # Le même paiement reçu deux fois.
    await rabbit.publier("payment.succeeded", paiement(commande), id_)
    await rabbit.publier("payment.succeeded", paiement(commande), id_)
    # Un message illisible est écarté sans bloquer les suivants.
    await rabbit.publier_brut("order.ready", b"{ casse")
    temoin = await course_disponible(api, rabbit)
    assert temoin["orderId"] != commande
    assert await trouver(api, commande) is None, "pas proposée avant d'être prête"

    await rabbit.publier("order.ready", {"orderId": commande})
    course = await jusqua(lambda: trouver(api, commande), "course disponible")
    attendu = paiement(commande)
    del attendu["restaurant"]["id"]
    assert course == {"id": course["id"], "status": "AVAILABLE", **attendu}
    courses = (await api.get("/deliveries/available", headers=jeton())).json()
    assert [c["orderId"] for c in courses].count(commande) == 1


async def test_les_evenements_peuvent_arriver_dans_le_desordre(
    api: httpx.AsyncClient, rabbit: Rabbit
) -> None:
    commande = str(uuid4())
    await rabbit.publier("order.ready", {"orderId": commande})
    await rabbit.publier("payment.succeeded", paiement(commande))
    await jusqua(lambda: trouver(api, commande), "course disponible")


async def test_un_seul_livreur_obtient_la_course(api: httpx.AsyncClient, rabbit: Rabbit) -> None:
    course = await course_disponible(api, rabbit)
    livreurs = [jeton() for _ in range(5)]
    reponses = await asyncio.gather(
        *(api.post(f"/deliveries/{course['id']}/accept", headers=livreur) for livreur in livreurs)
    )
    assert sorted(r.status_code for r in reponses) == [200, 409, 409, 409, 409]
    assert await trouver(api, course["orderId"]) is None
    perdant = next(r for r in reponses if r.status_code == 409)
    assert perdant.json()["code"] == "COURSE_DEJA_PRISE"


async def test_la_livraison_previent_order_une_seule_fois(api: httpx.AsyncClient, rabbit: Rabbit) -> None:
    course = await course_disponible(api, rabbit)
    livreur, autre = jeton(), jeton()

    async def agir(action: str, qui: dict[str, str] = livreur) -> httpx.Response:
        return await api.post(f"/deliveries/{course['id']}/{action}", headers=qui)

    assert (await agir("pickup")).status_code == 404, "pas encore la sienne"
    assert (await agir("accept")).json()["status"] == "ASSIGNED"
    assert (await agir("complete")).status_code == 409, "pas encore récupérée"
    assert (await agir("pickup", autre)).status_code == 404
    # Chaque action est rejouée : le téléphone a pu perdre la première réponse.
    for action, statut in [("accept", "ASSIGNED"), ("pickup", "PICKED_UP"), ("complete", "DELIVERED")]:
        for _ in range(2):
            reponse = await agir(action)
            assert (reponse.status_code, reponse.json()["status"]) == (200, statut)
        en_cours = (await api.get("/deliveries/mine", headers=livreur)).json()
        assert [c["id"] for c in en_cours] == ([] if statut == "DELIVERED" else [course["id"]])

    async def recus() -> bool:
        return len(rabbit.pour(course["orderId"])) >= 2

    await jusqua(recus, "événements de livraison")
    await asyncio.sleep(0.7)
    evenements = rabbit.pour(course["orderId"])
    assert [e["type"] for e in evenements] == ["delivery.picked_up", "delivery.completed"]
    for evenement in evenements:
        verifier_contrat(evenement)
        assert evenement["data"]["deliveryId"] == course["id"]


async def test_seul_un_livreur_connecte_entre(api: httpx.AsyncClient, rabbit: Rabbit) -> None:
    course = await course_disponible(api, rabbit)
    chemins = [("GET", "available"), ("GET", "mine"), ("GET", f"{course['id']}/route")]
    chemins += [("POST", f"{course['id']}/{action}") for action in ("accept", "pickup", "complete")]
    intrus = ec.generate_private_key(ec.SECP256R1())
    for methode, chemin in chemins:
        for role in ("client", "restaurant", "admin"):
            reponse = await api.request(methode, f"/deliveries/{chemin}", headers=jeton(role))
            assert (reponse.status_code, reponse.json()["code"]) == (403, "INTERDIT"), f"{role} {chemin}"
        for entetes in (
            {},
            {"authorization": "Bearer rien"},
            jeton(exp=time.time() - 10),
            jeton(aud="autre"),
            jeton(cle=intrus),
            jeton(kid="inconnu"),
        ):
            reponse = await api.request(methode, f"/deliveries/{chemin}", headers=entetes)
            assert (reponse.status_code, reponse.json()["code"]) == (401, "NON_CONNECTE")
    for inconnu in (str(uuid4()), "pas-un-id"):
        assert (await api.post(f"/deliveries/{inconnu}/accept", headers=jeton())).status_code == 404


async def test_l_itineraire_vient_du_fournisseur_puis_reste_disponible(
    api: httpx.AsyncClient, rabbit: Rabbit
) -> None:
    course = await course_disponible(api, rabbit)
    livreur = jeton()
    adresse = f"/deliveries/{course['id']}/route"
    await api.post(f"/deliveries/{course['id']}/accept", headers=livreur)
    itineraire = (await api.get(adresse, headers=livreur)).json()
    assert itineraire["source"] == "fournisseur"
    assert (itineraire["distanceMeters"], itineraire["durationSeconds"]) == (812, 191)
    assert itineraire["points"][0] == PARIS
    assert len(itineraire["points"]) == 3
    assert "Camille" not in json.dumps(Fournisseur.demandes), "le nom du client ne sort pas"

    Fournisseur.recherche_en_panne = Fournisseur.itineraire_en_panne = True
    assert (await api.get(adresse, headers=livreur)).json() == itineraire
    assert (await api.get(adresse, headers=jeton())).status_code == 404, "réservé à son livreur"


async def test_sans_fournisseur_l_itineraire_est_une_ligne_droite(
    api: httpx.AsyncClient, rabbit: Rabbit
) -> None:
    course = await course_disponible(api, rabbit)
    adresse = f"/deliveries/{course['id']}/route"
    Fournisseur.itineraire_en_panne = True
    itineraire = (await api.get(adresse, headers=jeton())).json()
    assert itineraire["source"] == "secours"
    assert itineraire["points"] == [PARIS, {"lat": 48.8559, "lng": 2.3601}]
    assert 550 < itineraire["distanceMeters"] < 620

    # La réponse de secours n'est pas gardée : le vrai trajet revient avec le fournisseur.
    Fournisseur.itineraire_en_panne = False
    assert (await api.get(adresse, headers=jeton())).json()["source"] == "fournisseur"


async def test_une_adresse_impossible_a_situer_donne_une_erreur_claire(
    api: httpx.AsyncClient, rabbit: Rabbit
) -> None:
    course = await course_disponible(api, rabbit)
    adresse = f"/deliveries/{course['id']}/route"
    # Rien, une autre rue (« rue Zzyxqw »), puis la ville entière : réponses vues sur le vrai service.
    for trouvees in ([], [{"type": "housenumber", "score": 0.45}], [{"type": "municipality", "score": 0.9}]):
        Fournisseur.adresses = trouvees
        reponse = await api.get(adresse, headers=jeton())
        assert (reponse.status_code, reponse.json()["code"]) == (404, "ADRESSE_INTROUVABLE")
    Fournisseur.recherche_en_panne = True
    reponse = await api.get(adresse, headers=jeton())
    assert (reponse.status_code, reponse.json()["code"]) == (503, "INDISPONIBLE")


def _contrat(fichier: str) -> Json:
    return yaml.safe_load((CONTRATS / fichier).read_text())


_registre: Registry[Any] = Registry().with_resource(
    "https://goodfood.local/commun.yaml",
    Resource.from_contents(
        {"$schema": "https://json-schema.org/draft/2020-12/schema", **_contrat("commun.yaml")}
    ),
)
_validateur = Draft202012Validator(
    _contrat("evenements.yaml"), registry=_registre, format_checker=FormatChecker()
)


def verifier_contrat(evenement: Json) -> None:
    _validateur.validate(evenement)
