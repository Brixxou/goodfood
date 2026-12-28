---
paths:
  - "infra/**"
  - "**/Dockerfile"
  - "**/compose*.y*ml"
---

# Infrastructure

- La cible est Minikube sur la machine de démo : tout doit partir d'un cluster vide avec une seule commande, sans dépendre d'un cloud.
- `catalog` a des requests CPU et un HorizontalPodAutoscaler. Sans requests ni metrics-server, le test de charge ne montre aucun pod ajouté.
- `minikube start` remet metrics-server à une mesure par minute : les pods s'ajoutent alors trop tard pour la démo. `accelererMesures()`, dans `infra/cluster.mjs`, le règle à 15 secondes à chaque `k8s.mjs` et `demo.mjs`.
- Images multi-étapes, utilisateur non root, versions fixées.
- Compose et Kubernetes décrivent le même système : un service, une variable ou une version changée d'un côté se change de l'autre.
- Une nouvelle route publique s'ajoute dans `infra/traefik/routes.yaml` et dans `infra/k8s/passerelle.yaml`. Un nouveau service s'ajoute dans `compose.yaml`, dans les dépendances de `passerelle`, dans `infra/k8s/` et dans `SERVICES` de `infra/k8s.mjs`.
- Dans le cluster, les conteneurs ne peuvent écrire que dans un volume. Un service qui a besoin d'un dossier temporaire le déclare dans son manifeste.
- `infra/postgres/` n'est joué qu'à la création du volume : après un changement, ou si `.env` a été supprimé, relancer avec `--vider` (`infra/local.mjs` ou `infra/k8s.mjs`).
- Une alerte de SonarQube ou de Trivy se corrige. L'écarter demande une raison écrite, dans `sonar-project.properties` ou `.trivyignore.yaml`.
- Un nouveau service s'ajoute aussi dans `SERVICES` de `infra/tests.mjs`, dans la boucle de `infra/qualite.mjs`, dans `IMAGES` de `infra/securite.mjs` et dans `sonar-project.properties`.
- Les secrets viennent de Secret Kubernetes ou de `.env` ignoré par git. Le dépôt contient seulement `.env.example`.
