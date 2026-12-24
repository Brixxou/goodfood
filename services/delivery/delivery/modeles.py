"""Les données échangées, telles que décrites dans contrats/delivery.yaml et contrats/evenements.yaml."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class Modele(BaseModel):
    # Un champ inconnu est refusé, comme dans les contrats.
    model_config = ConfigDict(extra="forbid")


class Position(Modele):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class Adresse(Modele):
    street: str
    postalCode: str
    city: str
    instructions: str | None = None


class Restaurant(Modele):
    name: str
    address: Adresse
    position: Position


class Course(Modele):
    id: UUID
    orderId: UUID
    status: Literal["WAITING", "AVAILABLE", "ASSIGNED", "PICKED_UP", "DELIVERED"]
    restaurant: Restaurant
    deliveryAddress: Adresse
    customerName: str


class Itineraire(Modele):
    points: list[Position] = Field(min_length=2)
    distanceMeters: int = Field(ge=0)
    durationSeconds: int = Field(ge=0)
    source: Literal["fournisseur", "secours"]


class RestaurantPaye(Restaurant):
    id: UUID


class DonneesPaiement(Modele):
    orderId: UUID
    customerName: str
    restaurant: RestaurantPaye
    deliveryAddress: Adresse


class DonneesPrete(Modele):
    orderId: UUID


class PaiementReussi(Modele):
    id: UUID
    type: Literal["payment.succeeded"]
    occurredAt: datetime
    data: DonneesPaiement


class CommandePrete(Modele):
    id: UUID
    type: Literal["order.ready"]
    occurredAt: datetime
    data: DonneesPrete


EvenementCommande = Annotated[PaiementReussi | CommandePrete, Field(discriminator="type")]
