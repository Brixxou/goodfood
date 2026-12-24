---
titre: Application web client
statut: en-cours
branche: SCRUM-13-parcours
jira: SCRUM-48
pris_par: Brixxou
resume: parcours complet du restaurant au suivi, et écran cuisine ; reste le statut livrée, avec delivery
maj: 2026-12-24
---

## Objectif

Un client passe une commande depuis le navigateur.

## Fini quand

- Le parcours complet se fait au clavier et à la souris, du restaurant au statut « livrée ».
- Un écran cuisine minimal permet au restaurant de passer une commande à « en préparation » puis « prête ».
- Le refus de paiement est affiché clairement et permet de réessayer.
- Un test de bout en bout couvre la commande.

## Fait et vérifié

- Base visuelle (SCRUM-85) : thème dans `apps/theme/theme.json`, mise en page, typographies et photos dans `apps/web`.
- Accueil avec recherche par ville et pages, menu d'un restaurant (SCRUM-7), rendus par le serveur avec les données de `catalog`.
- Regardé dans Chromium en 1440 et 390 px : restaurant fermé, plat épuisé, ville et restaurant inconnus, `catalog` arrêté puis relancé.
- Connexion et inscription, panier d'un seul restaurant gardé au rechargement, adresse, paiement simulé avec refus et réessai, suivi en direct, historique, écran cuisine.
- 4 tests dans un vrai navigateur (`npm run test:e2e`), lancés par la CI : parcours complet avec la cuisine, coupure réseau pendant le suivi, mélange de restaurants, débordement à 360 px, accès par rôle.
- `order` arrêté pendant un suivi : la page l'annonce et reprend seule à son retour.

## Reste à faire

- Voir une vraie commande aller jusqu'à « livrée », quand `delivery` et l'application mobile existeront.

## Pièges

- Avec Playwright, `isMobile` élargit la page si le contenu déborde : `innerWidth` ne révèle pas le débordement. Comparer à la largeur demandée.
