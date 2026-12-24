---
name: maj-systeme
description: Compare ce système agentique aux docs officielles de Claude Code et du modèle Opus actuel, puis propose les adaptations.
disable-model-invocation: true
---

Objectif : garder `.claude/` et `CLAUDE.md` alignés sur les docs officielles et sur l'usage réel du projet, sans les faire grossir.

1. Travaille sur une branche dédiée. Lance `node .claude/outils/veille.mjs` : il liste les sections de doc ajoutées (+), modifiées (~) ou retirées (-) depuis la dernière vérification, et signale un nouvel Opus.
2. Lis seulement les sections signalées qui peuvent toucher les fichiers indiqués par « concerne ». La plupart des changements de doc n'appellent aucune modification.
3. Si un nouvel Opus est paru, lis son guide de prompting en entier. Dans `.claude/systeme.json`, change `guide_modele` et l'URL du guide. Les alias de modèles suivent tout seuls, à condition que Claude Code soit à jour : relève `minimumVersion` dans `.claude/settings.json` si la doc demande une version plus récente.
4. Fais l'audit des instructions avec `/claude-api prompt-audit`, qui repère les consignes écrites pour d'anciens modèles, périmées ou contradictoires. S'il n'est pas disponible, relis-les avec les critères de `.claude/rules/systeme.md`.
5. Regarde aussi le projet : une consigne jamais utile, ou une correction que l'équipe a dû répéter. Retirer compte autant qu'ajouter.
6. Présente les changements proposés et leur raison, avec le lien de la section de doc. Applique ceux qui sont acceptés.
7. Lance `node .claude/outils/veille.mjs --enregistrer`, augmente `version` dans `.claude/systeme.json` si le système a changé, puis lance le vérificateur et les tests. La pull request met à jour tous les comptes d'un coup.

Si rien ne mérite de changer, dis-le et enregistre seulement la date.
