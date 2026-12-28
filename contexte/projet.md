# Le projet

Source : consignes orales de l'enseignant et contexte GoodFood. Ce fichier change seulement si les consignes changent.

## Éliminatoire s'il en manque un

1. Un backend en micro-services écrit avec **3 technologies différentes**.
2. Un **orchestrateur** (Kubernetes, Minikube suffit).
3. Une **application web** où l'on peut au minimum **passer une commande**.
4. Une **application mobile pour le livreur** : prendre une commande, **avoir un itinéraire**, déposer la commande.

## Attendu aussi

- Politique de sécurité applicative.
- Politique de qualité : SonarQube, avec un bon score.
- Politique de tests.
- Axes d'amélioration.
- Un scénario d'échec prévu dans la démo.
- Un test de charge qui montre des pods ajoutés dans le cluster. Il se lance en une commande au début de la démo, on montre le résultat plus tard.

## Soutenance

20 minutes, plus 15 de questions (30 minutes possibles en prenant sur les questions). Ordre :

1. Architecture cible du bloc 1.
2. Architecture réelle et explication des écarts : changement d'équipe, donc de compétences.
3. Démo, la plus grosse partie.
4. Politiques de sécurité, qualité et tests.
5. Améliorations.

## Architecture

| Techno | Services | Pourquoi |
|---|---|---|
| NestJS (TypeScript) | `auth`, `order` | cadre strict pour les règles métier, la validation, la sécurité |
| Rust (Axum) | `catalog` | démarrage quasi immédiat et faible empreinte : c'est lui qu'on met à l'échelle |
| FastAPI (Python) | `delivery` | événements et calcul d'itinéraire |

Autour : Traefik en passerelle, PostgreSQL, RabbitMQ, Kubernetes, web en Next.js, mobile livreur en Expo (React Native). Le paiement simulé est un module isolé dans `order`. Les statuts de ces choix sont dans `contexte/decisions/`.

L'architecture cible du bloc 1 est dans `docs/03-architecture/` de [l'ancien dépôt](https://github.com/Sounken/GoodFood-CESI).

## Règles métier

- Un panier contient les plats d'un seul restaurant.
- Le total est toujours recalculé côté serveur.
- Le paiement porte une clé d'idempotence.
- Cycle d'une commande : `PENDING_PAYMENT` → `PAID` → `PREPARING` → `READY` → `DELIVERING` → `DELIVERED`, avec `PAYMENT_FAILED` et `CANCELLED`.
- La livraison naît seulement de l'événement `payment.succeeded`.

## Suivi agile

Le projet est suivi dans Jira, que le jury regardera : https://goodfoodgroupe3.atlassian.net, projet `SCRUM`. Les besoins hors première version sont dans l'epic SCRUM-52, sans sprint : ils servent d'axes d'amélioration.

| Sprint | Dates | But |
|---|---|---|
| 0 | 24/12/2026 au 03/01/2027 | architecture, dépôt, backlog, contrats entre services |
| 1 | 04/01 au 15/01/2027 | socle, catalogue, comptes, commande, CI et SonarQube |
| 2 | 18/01 au 29/01/2027 | paiement, livraison, Kubernetes, commande sur le web |
| 3 | 01/02 au 12/02/2027 | mobile livreur, suivi en direct, montée en charge |
| 4 | 15/02 au 19/02/2027 | politiques, corrections, première répétition |
| 5 | 22/02 au 26/02/2027 | soutenance |

## Démo

- Nominal : commander sur le web, suivre le statut en direct, livrer depuis le mobile avec l'itinéraire.
- Échec : paiement refusé, la commande est annulée proprement.
- Résilience : `delivery` est coupé, la commande passe quand même, la course arrive au redémarrage.
- Charge : le nombre de pods de `catalog` augmente.

## À confirmer par l'équipe

- Gel du code le 19/02/2027 et soutenance la semaine du 22/02/2027 : dates reprises de l'ancien dépôt.
- L'ancien dépôt cite le sujet écrit : « tous les micro services […] mais pas avec toutes les fonctionnalités ». Nous en livrons 4 sur 10 : l'écart se défend, voir `docs/soutenance/questions.md`.
