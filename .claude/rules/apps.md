---
paths:
  - "apps/**"
---

# Applications

- `apps/web` : client en Next.js. `apps/livreur` : livreur en Expo. Les textes visibles sont en français.
- Les applications n'appellent que la passerelle. Leurs types viennent des contrats OpenAPI, pas d'une copie écrite à la main.
- Le prix affiché vient du serveur. Le total calculé côté client est indicatif et n'est jamais envoyé comme montant à payer.
- L'itinéraire du livreur est une exigence éliminatoire : prévoir un comportement correct quand le réseau ou le fournisseur de cartes ne répond pas.
- Une modification d'interface se vérifie en la regardant tourner (navigateur ou émulateur), pas seulement avec les tests.
- Couleurs, typographies et principes d'écran : `contexte/decisions/2026-12-24-direction-artistique.md`. Les valeurs sont définies à un seul endroit du code et réutilisées par les deux applications.
