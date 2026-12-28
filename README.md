# GoodFood

Commande de repas en ligne pour une franchise de 150 restaurants. Projet collectif CESI.

Ce dépôt contient le code et le système qui permet d'y travailler avec Claude Code depuis plusieurs abonnements. Le travail antérieur est dans [Sounken/GoodFood-CESI](https://github.com/Sounken/GoodFood-CESI).

## Démarrer

Il faut Git, Node 20 ou plus et Claude Code 2.1.354 ou plus (`claude update`), version minimale pour Opus 5.6.

1. Clone le dépôt et lance `claude` dedans.
2. Accepte de faire confiance au dossier : sans ça, les hooks ne tournent pas.
3. Dis sur quoi tu veux travailler, par exemple « prends le chantier 01 ».

Avec claude.ai/code, choisis simplement ce dépôt.

## Lancer le backend

Il faut Docker Desktop (ou Docker et Compose) et Node 20 ou plus.

```bash
node infra/local.mjs
```

La commande crée les mots de passe dans `.env`, construit le site et les services, puis attend qu'ils soient prêts. Le site est ensuite sur http://localhost:8080 et l'API sur http://localhost:8080/api. Les comptes `client@`, `cuisine@`, `livreur@` et `admin@goodfood.demo` partagent le mot de passe `DEMO_PASSWORD` de `.env`. Pour repartir de données neuves, ajoute `--vider`.

## Lancer sur Kubernetes

C'est la version de la soutenance. Il faut Docker, [Minikube](https://minikube.sigs.k8s.io/docs/start/), `kubectl` et 4 Go de mémoire donnés à Docker.

```bash
node infra/k8s.mjs
```

La commande crée le cluster, construit les images, les y copie et déploie tout. Les adresses et les comptes sont les mêmes qu'au-dessus. Relance-la après une modification : seuls les services changés redémarrent. Pour repartir d'un cluster vide, ajoute `--vider`. Les deux environnements utilisent le port 8080, donc un seul tourne à la fois : la commande arrête Compose, et `minikube stop -p goodfood` arrête le cluster.

Le test de charge dure 4 minutes et rend le terminal tout de suite :

```bash
node infra/charge.mjs
```

Pendant ou après, `node infra/charge.mjs --resultat` montre les pods ajoutés et les temps de réponse.

## Préparer la démo

```bash
node infra/demo.mjs
```

efface les commandes et les comptes des essais, remet le cluster dans son état de départ et vérifie que tout est prêt : site, comptes, itinéraire, pods. Le déroulé minuté est dans [docs/soutenance/demo.md](docs/soutenance/demo.md), les réponses aux questions probables dans [docs/soutenance/questions.md](docs/soutenance/questions.md).

## Mesurer la qualité et la sécurité

```bash
node infra/qualite.mjs
```

lance les tests des 4 services puis SonarQube, et affiche le score. Il faut en plus [uv](https://docs.astral.sh/uv/), Rust et `cargo-llvm-cov` (`cargo install cargo-llvm-cov` et `rustup component add llvm-tools`).

```bash
node infra/securite.mjs
```

cherche les secrets oubliés et les failles connues. Les règles et les résultats sont dans [la politique de sécurité](docs/politique-securite.md), [la politique de qualité](docs/politique-qualite.md) et [la politique de tests](docs/politique-tests.md).

## Lancer l'application du livreur

Le backend doit tourner. Installe Expo Go sur ton téléphone, mets-le sur le même Wi-Fi que l'ordinateur, puis :

```bash
cd apps/livreur
npm ci
npm start
```

Scanne le QR code (appareil photo sur iPhone, Expo Go sur Android) et connecte-toi avec `livreur@goodfood.demo`. L'application trouve seule l'adresse de l'ordinateur. Si elle ne répond pas, le pare-feu bloque sans doute les ports 8080 et 8081, ou le Wi-Fi isole les appareils : un partage de connexion règle ce second cas.

## Travailler à plusieurs comptes

Un compte Claude ne voit rien des autres : ni les conversations, ni la mémoire, ni le raisonnement. Le relais passe donc uniquement par ce dépôt.

| Moment | Ce que tu fais | Ce qui se passe |
|---|---|---|
| Ouvrir une session | rien | Claude reçoit l'état réel : chantiers de toutes les branches, décisions, retard à rattraper |
| Commencer | « prends le chantier 03 » | une branche, un fichier de chantier, et les autres comptes voient qu'il est pris |
| S'arrêter ou changer de compte | `/passation` | le chantier est mis à jour et poussé |
| Reprendre ailleurs | « reprends le chantier 03 » | Claude bascule sur la branche et continue |
| Trancher un choix | `/decision` | la raison est gardée pour l'équipe et pour le jury |

### Le quota tombe en plein travail

Dans le terminal, la barre du bas affiche ton quota, et Claude prépare la passation à partir de 85 %. Si la session est coupée quand même, cette commande marche sans Claude :

```bash
node .claude/outils/secours.mjs --pousser
```

Elle commite et pousse tout sur ta branche. L'autre compte sera prévenu de la coupure en l'ouvrant.

### Deux comptes sur la même machine

Donne un dossier de configuration à chacun :

```bash
CLAUDE_CONFIG_DIR=~/.claude-compte2 claude
```

Sous PowerShell :

```powershell
$env:CLAUDE_CONFIG_DIR="$HOME\.claude-compte2"; claude
```

Pour travailler en même temps, il faut aussi un dossier par session : `claude --worktree nom`.

## Ce qu'il y a dedans

| Chemin | Rôle |
|---|---|
| `CLAUDE.md` | ce que chaque session doit savoir |
| `docs/` | politiques de sécurité, de qualité et de tests, préparation de la soutenance |
| `contexte/projet.md` | exigences, architecture, soutenance |
| `contexte/chantiers/` | un fichier par chantier : fait, reste à faire, pièges |
| `contexte/decisions/` | une décision par fichier, avec sa raison |
| `.claude/rules/` | conventions chargées seulement quand Claude touche le dossier concerné |
| `.claude/skills/` | `/chantier`, `/passation`, `/decision`, `/maj-systeme` |
| `.claude/agents/` | `relecteur` (avant une pull request), `verificateur` (sorties longues) |
| `.claude/hooks/` | état au démarrage, quota, garde-fous git |
| `.claude/outils/` | secours, veille des docs, vérificateur |

Trois choses sont bloquées pour Claude : commiter un secret, pousser sur `main`, pousser du code sans mettre à jour son chantier. Ces garde-fous ne s'appliquent pas aux commandes que tu tapes toi-même : protège aussi `main` dans les réglages GitHub.

Tes préférences personnelles vont dans `CLAUDE.local.md` et `.claude/settings.local.json`, ignorés par git.

## Mettre le système à jour

Tape `/maj-systeme`. Il compare les docs officielles à la dernière version vérifiée, section par section, repère un nouvel Opus et propose les changements. Une fois la pull request fusionnée, tous les comptes en profitent au prochain `git pull`. Claude le rappelle quand la dernière vérification a plus de 30 jours.

Pour voir ce qui a changé sans utiliser Claude :

```bash
node .claude/outils/veille.mjs
```

Les modèles sont désignés par alias (`opus`, `haiku`) : ils suivent la dernière version dès que Claude Code est à jour.
