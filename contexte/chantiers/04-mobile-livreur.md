---
titre: Application mobile livreur
statut: en-cours
branche: SCRUM-49-mobile
jira: SCRUM-49
pris_par: Brixxou
resume: les trois écrans marchent dans le navigateur ; reste à les voir sur un vrai téléphone
maj: 2026-12-24
---

## Objectif

Un livreur traite une course de bout en bout sur un téléphone.

## Fini quand

- Voir les courses disponibles, en accepter une, voir l'itinéraire sur une carte, confirmer le dépôt.
- Le statut change en direct côté client web.
- Démontré sur un vrai téléphone ou un émulateur.

## Fait et vérifié

- `apps/livreur` : connexion, courses à prendre, course en cours avec carte, distance et durée, récupération, remise au client confirmée en deux appuis.
- 5 tests à l'écran dans la version navigateur (`npm run test:e2e`), lancés par la CI : parcours complet jusqu'à « livrée », réseau coupé puis application relancée, course prise par un autre, trajet indisponible, accès par rôle.
- Regardé en 390 et 360 px, avec un vrai trajet et le vrai fond de carte de l'IGN.
- Les versions iOS et Android se compilent (`npm run build`). Le serveur Expo donne bien au téléphone l'adresse de l'ordinateur.

## Reste à faire

- L'ouvrir sur un vrai téléphone avec Expo Go (`README.md`) et refaire une course complète : carte, clavier, trousseau et mode avion n'ont pas été vus sur un appareil.
- Évolution possible : afficher la position du livreur sur la carte.

## Pièges

- Expo Go n'accepte que certaines versions du SDK : l'essayer sur le téléphone de la démo bien avant la soutenance.
- Le téléphone et l'ordinateur doivent se voir sur le réseau. Prévoir un partage de connexion pour la salle.
- `auth` refuse plus de 20 connexions par minute : les tests gardent leurs jetons.
