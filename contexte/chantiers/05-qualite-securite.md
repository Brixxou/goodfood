---
titre: Qualité, sécurité et tests
statut: a-faire
branche: 
jira: SCRUM-50
pris_par: 
resume: SonarQube, scans de sécurité, et les trois politiques écrites
maj: 2026-12-24
---

## Objectif

Les politiques demandées existent et sont prouvées par des mesures.

## Fini quand

- SonarQube analyse les 3 langages et la quality gate passe.
- La CI bloque sur les dépendances vulnérables, les secrets et les tests en échec.
- Les politiques de sécurité, qualité et tests sont écrites et décrivent ce que la CI fait vraiment.

## Fait et vérifié

Rien.

## Reste à faire

Brancher les scans dès que les services existent, sans attendre la fin.

## Pièges

- Un scan dont l'échec est masqué (`|| true`) ne prouve rien devant le jury.
