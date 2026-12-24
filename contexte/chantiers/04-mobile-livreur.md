---
titre: Application mobile livreur
statut: a-faire
branche: 
jira: SCRUM-49
pris_par: 
resume: prendre une course, suivre un itinéraire, déposer la commande
maj: 2026-12-24
---

## Objectif

Un livreur traite une course de bout en bout sur un téléphone.

## Fini quand

- Voir les courses disponibles, en accepter une, voir l'itinéraire sur une carte, confirmer le dépôt.
- Le statut change en direct côté client web.
- Démontré sur un vrai téléphone ou un émulateur.

## Fait et vérifié

Rien.

## Reste à faire

L'API est prête (`contrats/delivery.yaml`), itinéraire et réponse de secours compris. Il reste l'application, et le choix du fond de carte à afficher.

## Pièges

- L'itinéraire est éliminatoire : le traiter en premier, pas à la fin.
