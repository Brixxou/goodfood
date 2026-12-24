---
titre: NestJS, Rust et FastAPI
statut: acceptee
date: 2026-12-24
---

## Contexte

Trois technologies différentes sont exigées pour les micro-services, sous peine d'élimination.

## Choix

TypeScript avec NestJS, Rust avec Axum, Python avec FastAPI. Rust va à `catalog`, le service qu'on met à l'échelle : il démarre vite et consomme peu, ce qui rend l'autoscaling visible.

## Conséquences

- Rust n'est pas dans les compétences déclarées de l'équipe et s'apprend plus lentement que Go, l'autre option envisagée. `catalog` reste donc un service simple.
- Trois chaînes d'outils à maintenir dans la CI et SonarQube.
