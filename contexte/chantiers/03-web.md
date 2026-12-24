---
titre: Application web client
statut: en-cours
branche: SCRUM-7-restaurants
jira: SCRUM-48
pris_par: Brixxou
resume: choisir un restaurant, composer un panier, commander, payer, suivre le statut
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

## Reste à faire

- Connexion, panier, commande et suivi, avec un test de bout en bout du parcours. Aucun test automatique des écrans pour l'instant.
- Écran cuisine.

## Pièges

Aucun pour l'instant.
