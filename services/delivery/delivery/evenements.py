import asyncio
import json
import logging

import aio_pika
from aio_pika.abc import AbstractIncomingMessage
from pydantic import TypeAdapter, ValidationError

from .base import Base
from .courses import Courses
from .modeles import EvenementCommande

journal = logging.getLogger("delivery.evenements")

ECHANGE = "goodfood"
FILE_COMMANDES = "delivery.commandes"
# Chaque service crée les deux files, avec les mêmes options : aucun ordre de démarrage n'est imposé.
FILES = {
    FILE_COMMANDES: ["payment.succeeded", "order.ready"],
    "order.livraisons": ["delivery.*"],
}
FORMAT: TypeAdapter[EvenementCommande] = TypeAdapter(EvenementCommande)


class Evenements:
    """Reçoit les événements de order et envoie ceux qui attendent dans la table outbox."""

    def __init__(self, url: str, base: Base, courses: Courses) -> None:
        self._url = url
        self._base = base
        self._courses = courses

    async def tourner(self) -> None:
        """Tourne jusqu'à l'arrêt du service. Sans RabbitMQ, les événements attendent en base."""
        while True:
            try:
                connexion = await aio_pika.connect(self._url, timeout=5)
                async with connexion:
                    await self._echanger(connexion)
            # Une boucle de fond ne doit jamais s'arrêter : toute erreur est écrite, puis on recommence.
            except Exception as erreur:
                journal.warning("RabbitMQ injoignable : %r", erreur)
            await asyncio.sleep(2)

    async def _echanger(self, connexion: aio_pika.abc.AbstractConnection) -> None:
        canal = await connexion.channel()
        await canal.set_qos(prefetch_count=1)
        echange = await canal.declare_exchange(ECHANGE, aio_pika.ExchangeType.TOPIC, durable=True)
        for nom, cles in FILES.items():
            file = await canal.declare_queue(nom, durable=True)
            for cle in cles:
                await file.bind(echange, cle)
            if nom == FILE_COMMANDES:
                await file.consume(self._recevoir)
        journal.info("connecté à RabbitMQ")
        while not (connexion.is_closed or canal.is_closed):
            await self._envoyer(echange)
            await asyncio.sleep(0.5)

    async def _envoyer(self, echange: aio_pika.abc.AbstractExchange) -> None:
        """Marque un événement envoyé une fois confirmé : il peut partir deux fois, jamais se perdre."""
        async with self._base.transaction() as connexion:
            # SKIP LOCKED : deux pods n'envoient pas les mêmes lignes.
            curseur = await connexion.execute(
                """SELECT id, type, data, occurred_at FROM outbox WHERE sent_at IS NULL
                   ORDER BY position LIMIT 50 FOR UPDATE SKIP LOCKED"""
            )
            for ligne in await curseur.fetchall():
                corps = {
                    "id": str(ligne["id"]),
                    "type": ligne["type"],
                    "occurredAt": ligne["occurred_at"].isoformat(),
                    "data": ligne["data"],
                }
                message = aio_pika.Message(
                    json.dumps(corps).encode(),
                    content_type="application/json",
                    message_id=corps["id"],
                    delivery_mode=aio_pika.DeliveryMode.PERSISTENT,
                )
                # Attend la confirmation de RabbitMQ.
                await echange.publish(message, ligne["type"], timeout=5)
                await connexion.execute("UPDATE outbox SET sent_at = now() WHERE id = %s", (ligne["id"],))

    async def _recevoir(self, message: AbstractIncomingMessage) -> None:
        try:
            evenement = FORMAT.validate_json(message.body)
        except ValidationError as erreur:
            journal.error("message illisible écarté : %s", erreur)
            await message.reject(requeue=False)
            return
        try:
            await self._courses.suivre_commande(evenement)
        except Exception as erreur:
            journal.error("%s à refaire : %r", evenement.type, erreur)
            await asyncio.sleep(1)
            await message.reject(requeue=True)
            return
        await message.ack()
