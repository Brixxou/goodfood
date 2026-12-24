# Contrats entre les services

Un contrat change avant le code, dans la même pull request que ceux qui l'utilisent. Vérifier : `npm ci && npm test` dans ce dossier.

| Fichier | Service | Adresse derrière la passerelle |
|---|---|---|
| `auth.yaml` | auth (NestJS) | `/api/auth` |
| `catalog.yaml` | catalog (Rust) | `/api/catalog` |
| `order.yaml` | order (NestJS) | `/api/orders` |
| `delivery.yaml` | delivery (FastAPI) | `/api/deliveries` |
| `evenements.yaml` | messages RabbitMQ | |
| `commun.yaml` | éléments partagés | |

Chaque service expose aussi `/health/live` et `/health/ready`, pour Kubernetes seulement : la passerelle ne les publie pas.

## Une commande, du panier à la livraison

```mermaid
sequenceDiagram
    actor C as Client
    participant O as order
    participant K as catalog
    participant D as delivery
    actor L as Livreur
    C->>O: passer commande
    O->>K: lire les prix
    O-->>C: PENDING_PAYMENT
    C->>O: payer
    O-->>C: PAID
    O--)D: payment.succeeded (course WAITING)
    Note over O: le restaurant passe à PREPARING puis READY
    O--)D: order.ready (course AVAILABLE)
    L->>D: accepter, puis récupérer
    D--)O: delivery.picked_up (DELIVERING)
    L->>D: déposer
    D--)O: delivery.completed (DELIVERED)
```

## Statuts d'une commande

| De | Vers | Qui |
|---|---|---|
| `PENDING_PAYMENT`, `PAYMENT_FAILED` | `PAID` ou `PAYMENT_FAILED` | le client paie |
| `PENDING_PAYMENT`, `PAYMENT_FAILED` | `CANCELLED` | le client annule |
| `PAID` | `PREPARING` | le restaurant |
| `PREPARING` | `READY` | le restaurant |
| `READY` | `DELIVERING` | `delivery.picked_up` |
| `DELIVERING` | `DELIVERED` | `delivery.completed`, accepté aussi depuis `READY` s'il arrive avant `delivery.picked_up` |

Tout autre passage est refusé avec 409.

## Règles des événements

- Échange RabbitMQ `goodfood` de type topic, clé de routage égale au `type`. Files durables `delivery.commandes` (`payment.succeeded`, `order.ready`) et `order.livraisons` (`delivery.*`).
- L'émetteur écrit l'événement dans sa table outbox avec la donnée, puis l'envoie. Il peut donc partir deux fois : le consommateur ignore un `id` déjà traité.
- `order` crée aussi la file de `delivery` : une commande payée avant le tout premier démarrage de `delivery` n'est pas perdue. Les deux services déclarent donc les files avec les mêmes options (`durable`, rien d'autre).
- Un message n'est acquitté qu'après l'enregistrement. Si `order.ready` arrive avant `payment.succeeded`, `delivery` crée la course quand le second arrive et la rend disponible tout de suite.
- L'ajout d'un champ facultatif dans un événement demande d'abord la mise à jour des consommateurs, car les champs inconnus sont refusés.
