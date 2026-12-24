---
titre: Le contexte partagé vit dans le dépôt
statut: acceptee
date: 2026-12-24
---

## Contexte

Le projet avance avec plusieurs abonnements Claude. Les conversations, le raisonnement et la mémoire automatique d'un compte sont illisibles depuis un autre.

## Choix

Tout ce qui doit survivre à une session est un fichier versionné dans `contexte/` ou `.claude/`. Un fichier par chantier et par décision, nommé par date pour les décisions, afin que deux comptes n'éditent jamais le même. L'état global n'est écrit nulle part : il est recalculé au démarrage depuis toutes les branches.

## Conséquences

- La mémoire automatique est désactivée dans `.claude/settings.json`.
- Le push est refusé à Claude si du code avance sans son chantier.
