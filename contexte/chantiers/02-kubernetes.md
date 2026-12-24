---
titre: Kubernetes et test de charge
statut: a-faire
branche: 
jira: SCRUM-47
pris_par: 
resume: déploiement sur Minikube, autoscaling de catalog et test de charge en une commande
maj: 2026-12-24
---

## Objectif

Tout le backend tourne sur Minikube et la montée en charge se voit.

## Fini quand

- Une commande déploie tout sur un Minikube vide.
- Une commande lance la charge, et `kubectl get hpa` montre des pods de `catalog` ajoutés.
- Le résultat reste consultable plusieurs minutes après, pour le montrer plus tard dans la démo.

## Fait et vérifié

Rien.

## Reste à faire

Attend le backend. Prévoir metrics-server et des requests CPU sur `catalog`, sans quoi l'autoscaler ne fait rien.

## Pièges

- À tester sur la machine de la démo, pas seulement sur celle qui développe.
