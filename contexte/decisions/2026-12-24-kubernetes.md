---
titre: Déploiement et montée en charge sur Minikube
statut: acceptee
date: 2026-12-24
---

## Contexte

L'orchestrateur est exigé sous peine d'élimination. Le jury veut voir des pods s'ajouter pendant un test de charge lancé en une commande.

## Choix

- Des manifestes Kubernetes écrits à la main et assemblés par Kustomize, inclus dans `kubectl`. Helm aurait ajouté un outil et un langage de modèles pour un seul déploiement.
- Traefik lit les objets Ingress et parle directement aux pods. Un pod ajouté reçoit donc aussitôt sa part des requêtes. En passant par l'adresse du Service, les connexions déjà ouvertes resteraient sur les anciens pods.
- Seul `catalog` monte en charge. Il ne garde rien en mémoire et ne fait que lire : c'est la partie que tous les clients consultent avant de commander.
- k6 tourne dans le cluster, sous forme de Job. Le terminal est libre pendant la démo et les mesures restent lisibles après la fin.
- Les images sont construites sur le poste puis copiées dans le cluster. Aucun registre d'images à gérer, et le cluster redémarre sans réseau.

## Conséquences

- PostgreSQL et RabbitMQ n'ont qu'un exemplaire. S'ils tombent, Kubernetes les relance avec leurs données, mais le service est coupé pendant ce temps. En production, il faudrait des versions répliquées.
- `auth` reste à un seul pod : sa limite de tentatives de connexion est gardée en mémoire.
- Tout tourne sur une seule machine : les pods ajoutés se partagent ses processeurs. Le test montre que l'autoscaler réagit, pas combien de clients une vraie production tiendrait.
