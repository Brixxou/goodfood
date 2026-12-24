---
titre: Backend de bout en bout
statut: en-cours
branche: SCRUM-56-contrats
jira: SCRUM-46
pris_par: Brixxou
resume: contrats écrits et en relecture (SCRUM-56) ; ensuite l'environnement local et les services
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

- Contrats des 4 services et des 4 événements dans `contrats/` : `npm test` passe (4 fichiers OpenAPI valides, 5 tests).

## Reste à faire

1. Faire relire `contrats/README.md` par les deux autres membres, puis fusionner SCRUM-56.
2. SCRUM-57 : Docker Compose avec PostgreSQL, RabbitMQ et Traefik, qui retire le préfixe `/api` et ne publie pas `/health`.
3. SCRUM-58 (`catalog`) et SCRUM-59 (`order`). `order` appelle `catalog` pour les prix, donc `catalog` d'abord.

## Pièges

- Dans les contrats YAML, une description entre accolades qui contient une virgule doit être entre guillemets, sinon elle crée une fausse clé. Un test le détecte.
- `catalog` est en Rust, que l'équipe n'a pas déclaré connaître : le garder petit et lisible, quelqu'un devra l'expliquer au jury.
