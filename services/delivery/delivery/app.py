import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

import httpx
from fastapi import FastAPI

from . import erreurs
from .base import Base
from .configuration import Configuration, lire_configuration
from .courses import Courses
from .evenements import Evenements
from .itineraires import Itineraires
from .jetons import Jetons
from .routes import routes, sante


def creer_application(configuration: Configuration | None = None) -> FastAPI:
    config = configuration or lire_configuration()

    @asynccontextmanager
    async def vie(app: FastAPI) -> AsyncIterator[None]:
        logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s : %(message)s")
        # httpx écrirait l'adresse complète de chaque client dans les journaux.
        logging.getLogger("httpx").setLevel(logging.WARNING)
        base = Base(config.database_url)
        await base.ouvrir()
        try:
            async with httpx.AsyncClient() as http:
                courses = Courses(base, Itineraires(config.cartes_url, http))
                app.state.base = base
                app.state.courses = courses
                app.state.jetons = Jetons(config.cles_url, http)
                boucle = asyncio.create_task(Evenements(config.rabbitmq_url, base, courses).tourner())
                try:
                    yield
                finally:
                    boucle.cancel()
                    with suppress(asyncio.CancelledError):
                        await boucle
        finally:
            await base.fermer()

    # La documentation de l'API est dans contrats/delivery.yaml.
    app = FastAPI(title="delivery", lifespan=vie, openapi_url=None)
    erreurs.installer(app)
    app.include_router(routes)
    app.include_router(sante)
    return app
