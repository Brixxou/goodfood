# Politique de qualité

## La règle

Une seule exigence, la même pour les 3 langages : la quality gate « GoodFood » de SonarQube passe sur **tout le code**, pas seulement sur le code récent. Elle est écrite dans [`infra/qualite.mjs`](../infra/qualite.mjs) et recréée à chaque lancement, donc personne ne peut la baisser sans que ça se voie dans git.

| Mesure | Attendu | Le 25/12/2026 |
|---|---|---|
| Sécurité | A | A |
| Fiabilité | A | A |
| Maintenabilité | A | A |
| Points sensibles relus | 100 % | aucun point à relire |
| Couverture des 4 services par les tests | au moins 80 % | 93,9 % |
| Code dupliqué | au plus 3 % | 0,6 % |

5 979 lignes analysées, 0 alerte ouverte.

![Tableau de bord SonarQube](sonarqube.png)

## La mesurer

```bash
node infra/qualite.mjs
```

La commande joue les tests des 4 services, démarre SonarQube dans Docker, lance l'analyse et affiche le score. Le détail est ensuite sur http://localhost:9000. À la première visite, SonarQube demande d'accepter un module ajouté : c'est son analyseur Rust officiel, dont l'empreinte est vérifiée dans [`infra/qualite/Dockerfile`](../infra/qualite/Dockerfile). Il faut Docker, Node, [uv](https://docs.astral.sh/uv/), Rust et `cargo-llvm-cov`. Sans rien installer, le score de chaque pull request se lit aussi sur la page du contrôle `sonarqube` dans GitHub.

## Ce que la première analyse a trouvé

Le 25/12/2026, la première analyse a donné D en sécurité et C en fiabilité, avec 15 alertes. Les vrais défauts ont été corrigés :

- `delivery` pouvait garder ses connexions ouvertes si l'arrêt se passait mal ;
- si le trousseau du téléphone tombait en panne, le livreur restait bloqué sur une session expirée ;
- une expression régulière du test de charge pouvait devenir très lente.

Deux alertes ont été écartées, avec leur raison dans [`sonar-project.properties`](../sonar-project.properties) : les scripts d'infrastructure prennent `docker` là où l'utilisateur l'a installé, et le test de charge parle à la passerelle sans sortir du cluster.

## Les règles suivies au quotidien

| Langage | Mise en forme et erreurs | Types |
|---|---|---|
| TypeScript | Biome | TypeScript en mode strict |
| Rust | rustfmt et Clippy, tout avertissement est une erreur | compilateur |
| Python | Ruff, règles de sécurité comprises | mypy en mode strict |

- Les échanges entre services sont décrits dans [`contrats/`](../contrats) avant d'être codés. Les types du site et de l'application mobile en sont tirés, et la CI échoue s'ils ne correspondent plus.
- Les versions des dépendances et des images sont fixées.
- `main` n'avance que par pull request.
- Un choix discutable est écrit dans [`contexte/decisions/`](../contexte/decisions), avec sa raison.

## Limites

La version gratuite de SonarQube ne cherche pas les injections (SQL, XSS). Le A en sécurité ne les couvre donc pas. Contre elles, on s'appuie sur les règles de la [politique de sécurité](politique-securite.md) et sur la relecture.

La couverture porte sur les 4 services. Le site et l'application mobile sont vérifiés par des parcours complets dans un navigateur, qui ne donnent pas de pourcentage. Voir la [politique de tests](politique-tests.md).
