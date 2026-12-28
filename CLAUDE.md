# GoodFood

Commande de repas en ligne pour une franchise de 150 restaurants. Projet collectif CESI, soutenu devant un jury : le code doit tourner en démo et chaque membre de l'équipe doit pouvoir l'expliquer.

Ce qu'il faut livrer, l'architecture et le vocabulaire : `contexte/projet.md`. À lire avant toute décision technique ou fonctionnelle.

## Plusieurs comptes Claude travaillent ici

Une session ne voit ni les conversations ni la mémoire des autres comptes. Ce qui n'est pas dans le dépôt et poussé n'existe pas pour eux.

- L'état du projet est injecté au démarrage : branche, chantiers ouverts sur toutes les branches, décisions.
- Un chantier = un fichier dans `contexte/chantiers/` = une branche. Avant de coder, ouvre ou reprends le chantier concerné (skill chantier). Si un autre compte l'a déjà en cours, dis-le au lieu de le doubler.
- Jira fait foi pour l'avancement, le jury le regardera. Les 6 chantiers de départ sont ses 6 epics. À plusieurs sur une même epic, crée un fichier et une branche par story, avec sa clé dans `jira`.
- Quand une partie est finie, au moment de pousser ou avant de s'arrêter, mets le fichier du chantier à jour (skill passation). Le push est refusé si le code a avancé sans lui.
- Un choix que quelqu'un pourrait remettre en cause plus tard, devant le jury par exemple, va dans `contexte/decisions/` (skill decision).
- Un piège ou une convention durable va dans la règle du dossier concerné, sous `.claude/rules/`. La mémoire automatique est coupée exprès : elle resterait sur une seule machine.

## Git

- `main` n'avance que par pull request. Commits petits, message en français à l'impératif, précédé de la clé Jira quand elle existe.
- Le jury peut demander l'historique : garde les vraies dates et les vrais auteurs, sans réécrire ce qui est poussé.

## Vérifier

- Système agentique : `node .claude/outils/verifier.mjs` puis `node --test .claude/tests/*.test.mjs`
- Contrats entre services : `npm ci && npm test` dans `contrats/`
- Environnement local : `node infra/local.mjs`, puis `npm run test:local` dans `contrats/`, qui compare les vraies réponses aux contrats
- Kubernetes : `node infra/k8s.mjs`, puis `npm run test:local` dans `contrats/`. Charge : `node infra/charge.mjs`, puis `node infra/charge.mjs --resultat`
- Démo : `node infra/demo.mjs` la remet à zéro et vérifie que tout est prêt. Un écran, un texte ou une commande qui change se change aussi dans `docs/soutenance/`
- Qualité : `node infra/qualite.mjs` (tests et couverture des 4 services, puis SonarQube ; `--sans-tests` garde la dernière couverture). Il faut `cargo-llvm-cov`
- Sécurité : `node infra/securite.mjs`, et `--images` après `node infra/local.mjs`
- `services/catalog` : `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` avec `DATABASE_URL` (rôle `catalog`, mot de passe dans `.env`)
- `services/auth` : `npm ci`, `npm run lint`, `npm test` avec `DATABASE_URL` (rôle `auth`)
- `services/order` : `npm ci`, `npm run lint`, puis `node infra/tests.mjs order` à la racine, qui teste dans une base et un espace RabbitMQ à part
- `services/delivery` : `uv sync`, `uv run ruff format --check .`, `uv run ruff check .`, `uv run mypy .`, puis `node infra/tests.mjs delivery` à la racine
- `apps/web` : `npm ci`, `npm run types` si un contrat a changé, `npm run lint`, `npm run build`, et `npm run test:e2e` sur l'environnement local démarré (`npx playwright install chromium` la première fois). `npm run dev` ouvre le site sur http://localhost:3000, backend lancé
- `apps/livreur` : `npm ci`, `npm run types` si un contrat a changé, `npm run lint`, `npm run build` (iOS, Android et navigateur), et `npm run test:e2e` sur l'environnement local démarré. Installer un paquet avec `npx expo install`, qui choisit la version du SDK
- Politiques lues par le jury : `docs/`. Une règle de sécurité, de qualité ou de test qui change se change aussi là.
- Services et applications : ajoute ici la commande de test et de lint de chacun quand il est créé.

Annonce comme fait ce que tu as exécuté, avec la commande et son résultat. Ce qui n'a pas pu être testé se dit aussi.
