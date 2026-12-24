---
titre: Backend de bout en bout
statut: a-faire
branche: 
pris_par: 
resume: commande, paiement simulé puis livraison à travers les 4 services, avec les tests
maj: 2026-12-24
---

## Objectif

Le parcours complet fonctionne en local avec Docker Compose, avant toute interface.

## Fini quand

- Un script passe une commande, la paie, crée la course et la termine à travers la passerelle.
- Un paiement refusé mène à `PAYMENT_FAILED` sans créer de course.
- `delivery` arrêté : la commande passe, la course apparaît au redémarrage.
- Chaque service a des tests unitaires, et le parcours a un test d'intégration.
- Les commandes de test et de lint de chaque service sont dans `CLAUDE.md`, et la CI les lance.

## Fait et vérifié

Rien.

## Reste à faire

1. Faire confirmer par l'équipe `contexte/decisions/2026-12-24-quatre-services.md`.
2. Écrire les contrats (OpenAPI et événements) avant le code, pour que deux comptes puissent avancer en parallèle.
3. Créer les services, en commençant par `catalog` et `order`.

## Pièges

- `catalog` est en Rust, que l'équipe n'a pas déclaré connaître : le garder petit et lisible, quelqu'un devra l'expliquer au jury.
