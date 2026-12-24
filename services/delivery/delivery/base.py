import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import psycopg
from psycopg import AsyncConnection
from psycopg.rows import DictRow, dict_row
from psycopg_pool import AsyncConnectionPool, PoolTimeout

from .erreurs import indisponible

journal = logging.getLogger("delivery.base")
MIGRATIONS = Path(__file__).parent.parent / "migrations"
# Nombre quelconque, propre à ce service : le verrou vaut pour toute la base.
VERROU_MIGRATIONS = 63_2026

Connexion = AsyncConnection[DictRow]


class Base:
    """Accès à PostgreSQL. Les valeurs passent toujours par %s, jamais dans le texte SQL."""

    def __init__(self, url: str) -> None:
        self._url = url
        self._pool = AsyncConnectionPool[Connexion](
            url,
            open=False,
            min_size=1,
            max_size=10,
            timeout=3,
            kwargs={"row_factory": dict_row, "connect_timeout": 3},
            # Écarte les connexions mortes après un redémarrage de PostgreSQL.
            check=AsyncConnectionPool.check_connection,
        )

    async def ouvrir(self) -> None:
        await self._migrer()
        await self._pool.open()

    async def fermer(self) -> None:
        await self._pool.close()

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[Connexion]:
        """Tout est enregistré, ou rien : la moindre erreur annule l'ensemble."""
        try:
            async with self._pool.connection() as connexion:
                yield connexion
        except (psycopg.OperationalError, PoolTimeout) as erreur:
            journal.error("base injoignable : %s", erreur)
            raise indisponible() from erreur

    async def lire(self, sql: str, valeurs: tuple[Any, ...] = ()) -> list[DictRow]:
        async with self.transaction() as connexion:
            return await (await connexion.execute(sql.encode(), valeurs)).fetchall()

    async def _migrer(self) -> None:
        async with await psycopg.AsyncConnection.connect(self._url, connect_timeout=10) as connexion:
            # Plusieurs pods peuvent démarrer ensemble : un seul migre, les autres attendent.
            await connexion.execute("SELECT pg_advisory_xact_lock(%s)", (VERROU_MIGRATIONS,))
            await connexion.execute("CREATE TABLE IF NOT EXISTS migrations (nom text PRIMARY KEY)")
            faites = {
                nom for (nom,) in await (await connexion.execute("SELECT nom FROM migrations")).fetchall()
            }
            for fichier in sorted(MIGRATIONS.glob("*.sql")):
                if fichier.name not in faites:
                    await connexion.execute(fichier.read_bytes())
                    await connexion.execute("INSERT INTO migrations VALUES (%s)", (fichier.name,))
