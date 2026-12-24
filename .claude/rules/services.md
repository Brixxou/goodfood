---
paths:
  - "services/**"
---

# Micro-services

- Un dossier par service : `services/auth` et `services/order` (NestJS), `services/catalog` (Rust, Axum), `services/delivery` (FastAPI). Garder les trois technologies est une exigence éliminatoire.
- Un service ne lit que son propre schéma PostgreSQL. Il apprend le reste par un événement RabbitMQ ou par l'API d'un autre service.
- Les événements passent par une table outbox, écrite dans la même transaction que la donnée. C'est ce qui permet la démonstration où `delivery` est coupé puis redémarre sans rien perdre. Les consommateurs supportent de recevoir deux fois le même événement.
- Le contrat (OpenAPI, format d'événement, dans `contrats/`) change avant le code et dans la même pull request que ses consommateurs.
- Chaque service expose une route de vivacité et une route de disponibilité, dont Kubernetes a besoin.
- `catalog` sera expliqué au jury par quelqu'un qui débute en Rust : code direct, peu de génériques, pas de macro maison.
