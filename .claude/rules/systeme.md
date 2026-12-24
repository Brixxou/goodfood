---
paths:
  - ".claude/**"
  - "CLAUDE.md"
  - "contexte/**"
---

# Écrire les instructions de ce système

Elles s'adressent à la génération Opus 5.6, qui suit une phrase simple à la lettre et planifie seule.

- N'écrire que ce que Claude ne peut pas trouver dans le code : une exigence, une décision et sa raison, un piège, une commande de vérification.
- Dire le résultat attendu et pourquoi, au ton normal. Pas de majuscules d'insistance, de « réfléchis étape par étape » ni de « sois rigoureux » : ces formules font sur-appliquer la consigne. La profondeur de réflexion se règle par l'effort (`medium` par défaut).
- Une liste numérotée seulement quand l'ordre compte.
- Une règle sans exception devient un hook ou une permission. Une préférence reste une phrase.
- Au plus près de l'usage : `CLAUDE.md` pour ce qui sert à chaque session, une règle avec `paths` pour un dossier, un skill pour une procédure, un agent pour un regard neuf ou une sortie longue.
- Modèles par alias (`opus`, `haiku`), jamais par numéro de version : les mises à jour se font alors sans rien toucher.
- Hooks et outils en Node sans dépendance, pour tourner sur Windows, macOS, Linux et en session cloud. Un changement de hook s'accompagne d'un test dans `.claude/tests/`.
- Après une modification : `node .claude/outils/verifier.mjs` et `node --test .claude/tests/*.test.mjs`.
