---
titre: Qualité, sécurité et tests
statut: en-cours
branche: SCRUM-50-qualite
jira: SCRUM-50
pris_par: Brixxou
resume: SonarQube, contrôles de sécurité et les trois politiques sont en place ; reste à protéger main sur GitHub
maj: 2026-12-25
---

## Objectif

Les politiques demandées existent et sont prouvées par des mesures.

## Fini quand

- SonarQube analyse les 3 langages et la quality gate passe.
- La CI bloque sur les dépendances vulnérables, les secrets et les tests en échec.
- Les politiques de sécurité, qualité et tests sont écrites et décrivent ce que la CI fait vraiment.

## Fait et vérifié

- `node infra/qualite.mjs` : tests et couverture des 4 services, puis SonarQube. Première analyse : D en sécurité, C en fiabilité, 15 alertes. Après correction : A partout, 0 alerte.
- `node infra/securite.mjs` : Gitleaks sur tout l'historique, Trivy sur les dépendances, les Dockerfiles et les manifestes. Essayé sur une copie piégée (fausse clé, vieux `lodash`, conteneur privilégié) : les trois sont trouvés et la commande échoue.
- PostgreSQL et RabbitMQ tournent sur un disque en lecture seule. `npm` et `pip` sont retirés de nos images.
- Les trois politiques sont dans `docs/`.
- `.github/workflows/qualite.yml` lance les deux commandes à chaque pull request et chaque lundi.

## Reste à faire

- Protéger `main` dans les réglages GitHub (Settings, Branches) : pull request obligatoire et vérifications réussies. Sans ça, un échec se voit mais n'empêche pas de fusionner (SCRUM-60).
- Mettre à jour les images de PostgreSQL, RabbitMQ et Traefik quand une nouvelle version sort.

## Pièges

- Un scan dont l'échec est masqué (`|| true`) ne prouve rien devant le jury.
- Un SonarQube installé avec un autre `.env` refuse le mot de passe. La commande dit comment repartir de zéro.
- Les chemins des rapports de couverture sont réécrits par `infra/tests.mjs` pour que SonarQube les retrouve. Lancé autrement, un rapport est ignoré et la couverture tombe.
