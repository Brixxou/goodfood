---
titre: Carte du livreur avec Leaflet et l'IGN, dans Expo Go
statut: acceptee
date: 2026-12-24
---

## Contexte

L'itinéraire sur mobile est éliminatoire et doit être montré sur un vrai téléphone, avec un réseau de salle incertain. Une carte Google dans l'application demande une clé et un moyen de paiement. Une carte native MapLibre demande de compiler l'application, donc un Mac ou un service en ligne pour un iPhone.

## Choix

La carte est une petite page web affichée dans l'application, avec Leaflet inclus dans le code et le fond de carte de l'IGN. L'application s'ouvre dans Expo Go, sans rien compiler. Elle n'a que trois écrans et le serveur décide lequel afficher : une bibliothèque de navigation n'apporterait rien.

## Conséquences

- La même carte tourne sur iPhone, Android et dans le navigateur des tests.
- Sans réseau, le fond de carte peut disparaître, mais le tracé reste. La course et son trajet sont gardés sur le téléphone.
- La position du livreur n'est pas affichée. Le bouton « Ouvrir dans Google Maps » donne le guidage.
- La version d'Expo Go du téléphone doit accepter le SDK du projet (58).
- Une application installable (APK ou App Store) reste une évolution : elle demandera une passerelle en HTTPS.
