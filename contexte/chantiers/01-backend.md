---
titre: Backend de bout en bout
statut: en-cours
branche: SCRUM-1-comptes
jira: SCRUM-46
pris_par: Brixxou
resume: contrats, environnement local, catalog et auth faits ; ensuite order (SCRUM-59)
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
- `node infra/local.mjs` démarre PostgreSQL, RabbitMQ, Traefik, `auth` et `catalog` sous Linux. Un rôle ne lit pas le schéma d'un autre service.
- `catalog` : 150 restaurants et 12 plats chacun, 11 tests, réponses conformes au contrat à travers la passerelle (`npm run test:local`). Base coupée : 503, puis reprise sans redémarrage.
- `auth` : inscription, connexion, jeton ES256, 4 comptes de démo, 20 essais par minute et par adresse IP. 9 tests, réponses conformes au contrat.

## Reste à faire

1. SCRUM-59 (`order`) : partir de la structure de `services/auth`, et lire les prix dans `http://catalog:3000/catalog/restaurants/{id}`. Son schéma et son rôle PostgreSQL s'appellent `orders`, car `order` est un mot réservé en SQL.
2. SCRUM-3 : le rôle est dans le jeton. Il reste à le contrôler dans `order` et `delivery`, avec un test de refus.
3. SCRUM-57 : essayer `node infra/local.mjs` sur les trois postes.

## Pièges

- La limite d'essais de `auth` est gardée en mémoire, donc par pod. Avec Docker Desktop, tous les clients peuvent avoir la même adresse IP.
- Les comptes de démo gardent le mot de passe de leur création : si `DEMO_PASSWORD` change, relancer avec `--vider`.
- Non testé sous Windows ni macOS.
- Les 150 restaurants sont fictifs : les villes sont bien placées, mais la rue ne correspond pas à la position. L'itinéraire part de la position.
- Dans les contrats YAML, une description entre accolades qui contient une virgule doit être entre guillemets, sinon elle crée une fausse clé. Un test le détecte.
- `catalog` est en Rust, que l'équipe n'a pas déclaré connaître : le garder petit et lisible, quelqu'un devra l'expliquer au jury.
