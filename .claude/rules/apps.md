---
paths:
  - "apps/**"
---

# Applications

- `apps/web` : client en Next.js. `apps/livreur` : livreur en Expo. Les textes visibles sont en français.
- Les applications n'appellent que la passerelle. Leurs types viennent des contrats OpenAPI, pas d'une copie écrite à la main.
- Le prix affiché vient du serveur. Le total calculé côté client est indicatif et n'est jamais envoyé comme montant à payer.
- Sur le site, le jeton est dans un cookie `httpOnly` : le JavaScript de la page ne peut pas le lire. Les appels connectés partent du serveur Next (`src/actions.ts`, `src/api/client.ts`). Seuls la connexion et l'inscription partent du navigateur, pour que la limite d'essais de `auth` reste par adresse IP.
- Dans `apps/livreur`, l'écran affiché découle de ce que répond `delivery`, relu toutes les 5 secondes (`src/livraison.ts`). Aucune étape n'avance sans l'accord du serveur.
- Les fichiers `.web.ts(x)` de `apps/livreur` ne servent qu'aux tests dans un navigateur. Un changement de la carte, du trousseau ou de l'adresse de l'API se vérifie aussi sur un téléphone.
- Expo change à chaque SDK : lire la documentation de la version de `package.json` avant d'utiliser une API.
- L'itinéraire du livreur est une exigence éliminatoire : prévoir un comportement correct quand le réseau ou le fournisseur de cartes ne répond pas.
- Une modification d'interface se vérifie en la regardant tourner (navigateur ou émulateur), pas seulement avec les tests.
- Couleurs, typographies et principes d'écran : `contexte/decisions/2026-12-24-direction-artistique.md`. Les valeurs sont dans `apps/theme/theme.json`, réutilisé par les deux applications.
