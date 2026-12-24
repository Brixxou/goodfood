import logging
from uuid import UUID

from psycopg.rows import DictRow
from psycopg.types.json import Jsonb

from .base import Base, Connexion
from .erreurs import Erreur, introuvable
from .itineraires import Itineraires
from .modeles import CommandePrete, Course, EvenementCommande, Itineraire, PaiementReussi

journal = logging.getLogger("delivery.courses")


class Courses:
    def __init__(self, base: Base, itineraires: Itineraires) -> None:
        self._base = base
        self._itineraires = itineraires

    async def lister_disponibles(self) -> list[Course]:
        lignes = await self._base.lire(
            "SELECT * FROM deliveries WHERE status = 'AVAILABLE' ORDER BY created_at LIMIT 50"
        )
        return [_vers_course(ligne) for ligne in lignes]

    async def lister_en_cours(self, livreur: UUID) -> list[Course]:
        lignes = await self._base.lire(
            """SELECT * FROM deliveries WHERE courier_id = %s AND status IN ('ASSIGNED', 'PICKED_UP')
               ORDER BY created_at""",
            (livreur,),
        )
        return [_vers_course(ligne) for ligne in lignes]

    async def accepter(self, livreur: UUID, id_: UUID) -> Course:
        async with self._base.transaction() as connexion:
            ligne = await _verrouiller(connexion, id_)
            # Rejouer une action déjà faite rend la course : le téléphone a pu perdre la réponse.
            if ligne["courier_id"] == livreur:
                return _vers_course(ligne)
            if ligne["courier_id"]:
                raise Erreur(409, "COURSE_DEJA_PRISE", "Un autre livreur a pris cette course.")
            if ligne["status"] != "AVAILABLE":
                raise Erreur(409, "COURSE_PAS_PRETE", "Le restaurant n'a pas terminé la préparation.")
            return await _changer(connexion, id_, "ASSIGNED", livreur)

    async def recuperer(self, livreur: UUID, id_: UUID) -> Course:
        async with self._base.transaction() as connexion:
            ligne = await _verrouiller(connexion, id_, livreur)
            if ligne["status"] != "ASSIGNED":
                return _vers_course(ligne)
            await _publier(connexion, "delivery.picked_up", ligne)
            return await _changer(connexion, id_, "PICKED_UP", livreur)

    async def deposer(self, livreur: UUID, id_: UUID) -> Course:
        async with self._base.transaction() as connexion:
            ligne = await _verrouiller(connexion, id_, livreur)
            if ligne["status"] == "DELIVERED":
                return _vers_course(ligne)
            if ligne["status"] != "PICKED_UP":
                raise Erreur(409, "PAS_RECUPEREE", "Confirmez d'abord la récupération au restaurant.")
            await _publier(connexion, "delivery.completed", ligne)
            return await _changer(connexion, id_, "DELIVERED", livreur)

    async def lire_itineraire(self, livreur: UUID, id_: UUID) -> Itineraire:
        lignes = await self._base.lire(
            "SELECT * FROM deliveries WHERE id = %s AND (courier_id = %s OR status = 'AVAILABLE')",
            (id_, livreur),
        )
        if not lignes:
            raise introuvable()
        if lignes[0]["route"]:
            return Itineraire.model_validate(lignes[0]["route"])
        course = _vers_course(lignes[0])
        # Hors transaction : une connexion à la base ne doit pas attendre le fournisseur de cartes.
        itineraire = await self._itineraires.calculer(course.restaurant.position, course.deliveryAddress)
        if itineraire.source == "fournisseur":
            async with self._base.transaction() as connexion:
                await connexion.execute(
                    "UPDATE deliveries SET route = %s WHERE id = %s", (Jsonb(itineraire.model_dump()), id_)
                )
        return itineraire

    async def suivre_commande(self, evenement: EvenementCommande) -> None:
        """Applique un événement de order. Reçu deux fois ou dans le désordre, il ne crée qu'une course."""
        commande = evenement.data.orderId
        async with self._base.transaction() as connexion:
            # Les deux événements d'une commande passent l'un après l'autre, même sur deux pods.
            await connexion.execute("SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))", (str(commande),))
            nouveau = await connexion.execute(
                "INSERT INTO received_events VALUES (%s) ON CONFLICT DO NOTHING", (evenement.id,)
            )
            if nouveau.rowcount == 0:
                return
            match evenement:
                case PaiementReussi(data=paiement):
                    await connexion.execute(
                        """INSERT INTO deliveries
                               (order_id, status, restaurant, customer_name, delivery_address)
                           VALUES (
                               %(id)s,
                               CASE WHEN EXISTS (SELECT FROM ready_orders WHERE order_id = %(id)s)
                                    THEN 'AVAILABLE' ELSE 'WAITING' END,
                               %(restaurant)s, %(client)s, %(adresse)s
                           ) ON CONFLICT (order_id) DO NOTHING""",
                        {
                            "id": commande,
                            "restaurant": Jsonb(
                                paiement.restaurant.model_dump(exclude={"id"}, exclude_none=True)
                            ),
                            "client": paiement.customerName,
                            "adresse": Jsonb(paiement.deliveryAddress.model_dump(exclude_none=True)),
                        },
                    )
                case CommandePrete():
                    await connexion.execute(
                        "INSERT INTO ready_orders VALUES (%s) ON CONFLICT DO NOTHING", (commande,)
                    )
                    await connexion.execute(
                        """UPDATE deliveries SET status = 'AVAILABLE'
                           WHERE order_id = %s AND status = 'WAITING'""",
                        (commande,),
                    )


async def _verrouiller(connexion: Connexion, id_: UUID, livreur: UUID | None = None) -> DictRow:
    """Bloque la ligne jusqu'à la fin de la transaction : deux livreurs passent l'un après l'autre."""
    curseur = await connexion.execute("SELECT * FROM deliveries WHERE id = %s FOR UPDATE", (id_,))
    ligne = await curseur.fetchone()
    if not ligne or (livreur and ligne["courier_id"] != livreur):
        raise introuvable()
    return ligne


async def _changer(connexion: Connexion, id_: UUID, statut: str, livreur: UUID) -> Course:
    curseur = await connexion.execute(
        "UPDATE deliveries SET status = %s, courier_id = %s WHERE id = %s RETURNING *", (statut, livreur, id_)
    )
    ligne = await curseur.fetchone()
    assert ligne  # noqa: S101 - la ligne est verrouillée juste avant
    return _vers_course(ligne)


async def _publier(connexion: Connexion, type_: str, ligne: DictRow) -> None:
    donnees = {"orderId": str(ligne["order_id"]), "deliveryId": str(ligne["id"])}
    await connexion.execute("INSERT INTO outbox (type, data) VALUES (%s, %s)", (type_, Jsonb(donnees)))


def _vers_course(ligne: DictRow) -> Course:
    return Course(
        id=ligne["id"],
        orderId=ligne["order_id"],
        status=ligne["status"],
        restaurant=ligne["restaurant"],
        deliveryAddress=ligne["delivery_address"],
        customerName=ligne["customer_name"],
    )
