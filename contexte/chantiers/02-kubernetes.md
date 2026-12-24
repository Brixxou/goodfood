---
titre: Kubernetes et test de charge
statut: en-cours
branche: SCRUM-47-kubernetes
jira: SCRUM-47, SCRUM-67, SCRUM-68, SCRUM-69
pris_par: Brixxou
resume: déploiement sur Minikube, autoscaling de catalog et test de charge en une commande, reste l'essai sur la machine de démo
maj: 2026-12-24
---

## Objectif

Tout le backend tourne sur Minikube et la montée en charge se voit.

## Fini quand

- Une commande déploie tout sur un Minikube vide.
- Une commande lance la charge, et `kubectl get hpa` montre des pods de `catalog` ajoutés.
- Le résultat reste consultable plusieurs minutes après, pour le montrer plus tard dans la démo.
- Les deux commandes ont été essayées sur la machine de démo.

## Fait et vérifié

- `node infra/k8s.mjs` : cluster vide déployé en 3 min 40, images comprises, puis 19 secondes pour une relance. Sur ce cluster, contrats 5/5 et parcours du site 4/4.
- `node infra/charge.mjs` : 118 498 requêtes en 4 minutes, aucune en erreur, 95 % sous 1,5 ms. `catalog` passe à 8 pods, alors que la machine reste vers 30 % de processeur.
- Un pod de `catalog` supprimé pendant la charge : aucune requête perdue.
- `delivery` coupé (`--replicas=0`) : 503 sur ses routes, une commande se paie et se prépare quand même, la course apparaît 4 secondes après la remise en route.
- Pod de PostgreSQL supprimé : 503 pendant 1,6 seconde, données gardées.
- La CI rejoue le déploiement et la charge sur un Minikube neuf.

## Reste à faire

- Lancer les deux commandes sur la machine de démo, avec le téléphone du livreur.

## Pièges

- L'autoscaler a besoin de 30 secondes à 1 minute après le lancement de la charge. Il retire les pods 2 minutes après la fin.
- Kubernetes oublie les étapes de la montée en charge au bout d'une heure. Les mesures de k6 restent jusqu'au test suivant.
- La démo de panne : `kubectl --context goodfood -n goodfood scale deploy/delivery --replicas=0`, puis `--replicas=1`.
- Sans `replicas` dans `infra/k8s/catalog.yaml`, exprès : l'écrire annulerait le travail de l'autoscaler à chaque relance.
