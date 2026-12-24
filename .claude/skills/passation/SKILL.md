---
name: passation
description: Met à jour le chantier et pousse pour qu'un autre compte Claude puisse reprendre sans contexte. À utiliser avant de pousser du code, en fin de session, quand un quota approche, ou quand on dit « je m'arrête », « je passe la main » ou « on change de compte ».
---

Le lecteur est un autre Claude, sur un autre compte, qui n'a que le dépôt. Il doit pouvoir continuer sans poser de question.

Dans le fichier du chantier de cette branche :

- `resume` et `maj` : la phrase que tous les comptes liront au démarrage. `statut: bloque` si la suite dépend de quelqu'un, en disant de qui et de quoi.
- **Fait et vérifié** : seulement ce qui a été exécuté, avec la commande et son résultat. Le reste va dans « Reste à faire » ou « Pièges ».
- **Reste à faire** : la prochaine action d'abord, avec le fichier, la fonction et l'erreur exacte s'il y en a une.
- **Pièges** : ce qui a été essayé sans succès et pourquoi, pour ne pas le refaire.

Réécris les sections au lieu d'empiler un journal : git garde l'historique, et un fichier court est lu en entier. Une décision prise en route va dans `contexte/decisions/`, une convention durable dans `.claude/rules/`.

Si le chantier remplit tous ses critères « Fini quand », passe-le à `statut: termine`, fais relire la branche par l'agent relecteur, puis propose la pull request.

Supprime la note de `contexte/interruptions/` de cette branche si elle existe. Lance `node .claude/outils/verifier.mjs`, commite et pousse. Du travail inachevé se pousse aussi, avec un message qui le dit : non poussé, il est invisible.

Mets Jira à jour avec le connecteur Atlassian (projet `SCRUM`), sans demander : ticket « En cours » quand le travail commence, « Revue en cours » à la pull request, « Terminé(e) » une fois ses critères vérifiés et la branche fusionnée. Le travail découvert en route devient un ticket. Sans connecteur, donne la liste des changements à faire.

Termine en donnant la branche et la phrase à taper dans l'autre compte, par exemple « reprends le chantier 01 ».
