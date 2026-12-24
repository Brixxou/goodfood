---
titre: Backend de bout en bout
statut: en-cours
branche: SCRUM-63-livraison
jira: SCRUM-46
pris_par: Brixxou
resume: les 4 services tournent, de la commande à la livraison ; ensuite Kubernetes (SCRUM-47)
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
- `order` : commande au prix de `catalog`, paiement simulé avec clé d'idempotence, annulation, préparation, suivi en direct. 10 tests (`node infra/tests.mjs order`), dont le contrôle des rôles et les événements comparés au contrat.
- RabbitMQ et `auth` arrêtés : la commande est prise et payée, l'événement part 4 secondes après leur retour.
- `delivery` : course créée par événement, proposée quand la commande est prête, un seul livreur par course, itinéraire de l'IGN avec réponse de secours. 8 tests (`node infra/tests.mjs delivery`), dont doublons, désordre et contrôle des rôles.
- Parcours complet à travers la passerelle, du panier à « livrée » : `npm run test:local` et le test de `apps/web`.
- `delivery` arrêté : la commande est payée et préparée, la course apparaît 1,3 seconde après son redémarrage. PostgreSQL coupé : 503, puis reprise sans redémarrage.
- Vrai service de l'IGN interrogé avec le code de `delivery` : trajets corrects à Paris et à Marseille, adresses inventées refusées.

## Reste à faire

- Interroger l'IGN depuis le conteneur `delivery` : l'environnement de développement utilisé ne le permettait pas. Avec Internet, ouvrir l'itinéraire d'une course et vérifier que `source` vaut `fournisseur`.
- `order` accepte une adresse à l'autre bout de la France (Paris vers Marseille : 776 km). Fixer une distance maximale si le jury risque d'y penser.

## Pièges

- Un paiement refusé doit être enregistré avant de répondre 402 : lever l'erreur dans la transaction annulerait la trace du refus.
- Les événements de test vont dans l'espace RabbitMQ `tests_order`. Un message envoyé à la main dans l'espace principal deviendrait une vraie course.
- La limite d'essais de `auth` est gardée en mémoire, donc par pod. Avec Docker Desktop, tous les clients peuvent avoir la même adresse IP.
- Les comptes de démo gardent le mot de passe de leur création : si `DEMO_PASSWORD` change, relancer avec `--vider`.
- Non testé sous Windows ni macOS.
- Les 150 restaurants sont fictifs : les villes sont bien placées, mais la rue ne correspond pas à la position. L'itinéraire part de la position.
- Dans les contrats YAML, une description entre accolades qui contient une virgule doit être entre guillemets, sinon elle crée une fausse clé. Un test le détecte.
- `catalog` est en Rust, que l'équipe n'a pas déclaré connaître : le garder petit et lisible, quelqu'un devra l'expliquer au jury.
