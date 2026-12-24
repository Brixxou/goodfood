---
paths:
  - "services/**"
---

# Micro-services

- Un dossier par service : `services/auth` et `services/order` (NestJS), `services/catalog` (Rust, Axum), `services/delivery` (FastAPI). Garder les trois technologies est une exigence éliminatoire.
- Un service ne lit que son propre schéma PostgreSQL. Il apprend le reste par un événement RabbitMQ ou par l'API d'un autre service.
- Les événements passent par une table outbox, écrite dans la même transaction que la donnée. C'est ce qui permet la démonstration où `delivery` est coupé puis redémarre sans rien perdre. Les consommateurs supportent de recevoir deux fois le même événement.
- Le contrat (OpenAPI, format d'événement, dans `contrats/`) change avant le code et dans la même pull request que ses consommateurs.
- Les services NestJS suivent `services/auth` : `Base` pour le SQL, `Erreur` et `FiltreErreurs` pour les réponses, migrations SQL avec node-pg-migrate, Biome pour le style. `useImportType` y reste coupé : un `import type` sur une classe injectée casse l'injection de NestJS au démarrage.
- `delivery` garde le même découpage que `order`, en Python : `base.py`, `jetons.py`, `evenements.py`, `courses.py`. Les dépendances sont gérées par `uv` et figées dans `uv.lock`.
- RabbitMQ, `auth` et `catalog` peuvent être absents au démarrage d'un service : il démarre quand même et s'y reconnecte. Seule sa propre base compte pour `/health/ready`.
- `order` et `delivery` vérifient les jetons avec `http://auth:3000/auth/.well-known/jwks.json`, l'émetteur `goodfood-auth` et le destinataire `goodfood`, et refusent les autres rôles avec 403.
- Chaque service expose une route de vivacité et une route de disponibilité, dont Kubernetes a besoin.
- `catalog` sera expliqué au jury par quelqu'un qui débute en Rust : code direct, peu de génériques, pas de macro maison.
