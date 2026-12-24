---
paths:
  - "infra/**"
  - "**/Dockerfile"
  - "**/compose*.y*ml"
---

# Infrastructure

- La cible est Minikube sur la machine de démo : tout doit partir d'un cluster vide avec une seule commande, sans dépendre d'un cloud.
- `catalog` a des requests CPU et un HorizontalPodAutoscaler. Sans requests ni metrics-server, le test de charge ne montre aucun pod ajouté.
- Images multi-étapes, utilisateur non root, versions fixées.
- Les secrets viennent de Secret Kubernetes ou de `.env` ignoré par git. Le dépôt contient seulement `.env.example`.
