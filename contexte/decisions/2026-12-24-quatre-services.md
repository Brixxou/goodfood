---
titre: Quatre services au lieu de dix
statut: proposee
date: 2026-12-24
---

## Contexte

La cible du bloc 1 comptait davantage de services. L'équipe et ses compétences ont changé.

## Choix

Quatre services complets : `auth`, `order`, `catalog`, `delivery`. Le paiement simulé est un module de `order`. Traefik en passerelle, un schéma PostgreSQL par service, RabbitMQ pour les événements.

## Conséquences

- Argument devant le jury : quatre services complets, testés et mis à l'échelle valent mieux que dix partiels, et la communication par événements permet d'en ajouter sans toucher aux autres.
- Réservation, gestion de franchise, analytique et notifications deviennent des axes d'amélioration.
- À confirmer par toute l'équipe avant de coder.
