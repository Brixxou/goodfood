---
titre: Itinéraires par la Géoplateforme de l'IGN
statut: acceptee
date: 2026-12-24
---

## Contexte

L'application livreur doit donner un itinéraire, sous peine d'élimination. La commande contient une adresse, pas une position : il faut la situer sur la carte, puis calculer le trajet.

## Choix

`delivery` appelle la Géoplateforme de l'IGN (`data.geopf.fr`) pour les deux étapes. C'est un service public français, sans compte ni clé d'accès. Google Maps demande une clé et un moyen de paiement. Le serveur de démonstration d'OSRM ne cherche pas d'adresse et n'est pas prévu pour un vrai service.

## Conséquences

- Le service ne couvre que la France, comme la franchise.
- Il reçoit l'adresse de livraison, jamais le nom du client.
- Le trajet reçu est gardé dans la base. Pour la soutenance, l'ouvrir une fois avant la démo le rend disponible même sans réseau.
- Si le calcul du trajet tombe, l'application affiche une ligne droite marquée `secours`. Si l'adresse ne peut pas être située, elle affiche l'adresse sans trajet.
- L'IGN rend l'adresse la plus proche même pour une rue inventée. `delivery` refuse les résultats de score inférieur à 0,5, mais quelques fausses adresses passent encore.
