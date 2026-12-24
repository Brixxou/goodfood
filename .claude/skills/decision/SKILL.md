---
name: decision
description: Enregistre une décision d'architecture, d'outil ou de périmètre avec sa raison. À utiliser quand on tranche entre plusieurs options, qu'on s'écarte de l'architecture prévue ou qu'on annule une décision passée.
argument-hint: "[la décision]"
---

Décision : $ARGUMENTS

Crée `contexte/decisions/AAAA-MM-JJ-sujet.md` avec l'en-tête `titre`, `statut` (`proposee`, `acceptee` ou `remplacee`) et `date`, puis trois sections courtes : Contexte, Choix, Conséquences. Les fichiers existants servent d'exemple.

- Le jury demandera pourquoi. Note l'option écartée la plus sérieuse et ce qui l'a écartée, ainsi que ce que le choix coûte.
- `acceptee` veut dire qu'un membre de l'équipe l'a dit. Une idée de Claude reste `proposee`.
- Une décision acceptée ne se réécrit pas : crée la nouvelle, puis passe l'ancienne à `remplacee` avec un lien vers elle.
- Si l'architecture change, mets aussi à jour `contexte/projet.md`.
