---
titre: Soutenance et démo
statut: en-cours
branche: SCRUM-51-soutenance
jira: SCRUM-51
pris_par: Brixxou
resume: diapos, déroulé minuté, fiches de questions et remise à zéro prêts ; restent les répétitions de l'équipe et la vidéo
maj: 2026-12-28
---

## Objectif

Une présentation de 20 minutes répétée, avec une démo qui marche.

## Fini quand

- Le script de démo est écrit et a été joué en entier deux fois sans erreur.
- Chaque membre sait expliquer chaque service.
- Un enregistrement vidéo de la démo sert de secours.

## Fait et vérifié

- `node infra/demo.mjs` remet la démo à zéro et vérifie qu'elle est prête. Essayé avec des commandes, un compte créé et `delivery` resté coupé : tout est revenu à l'état de départ.
- `docs/soutenance/demo.md` : déroulé minuté, qui parle, quoi taper, quoi faire si ça casse. Joué deux fois par un navigateur piloté sur Minikube, sans erreur : commande, refus, paiement, livraison, panne de `delivery`, charge.
- `docs/soutenance/questions.md` : une fiche par service et les questions sur l'ensemble.
- 15 diapos avec le texte de chacun en notes : https://claude.ai/artifact/T4rngohTox35aSm6MPve19 (privées, à partager depuis le compte qui les a créées). Copies pour l'équipe : `docs/soutenance/diapos.pdf` et `docs/soutenance/texte.md`, à refaire si une diapo change.
- `npm run web` dans `apps/livreur` : l'application du livreur dans un navigateur, en secours du téléphone.
- L'autoscaler réagissait trop tard après un redémarrage du cluster : corrigé, le premier pod s'ajoute en moins d'une minute.

## Reste à faire

- Jouer la démo sur l'ordinateur de la soutenance, avec un vrai téléphone (SCRUM-67, SCRUM-37). L'itinéraire n'a pas pu être essayé depuis le cluster ici, faute d'accès à l'IGN ; la CI le vérifie.
- Première répétition à trois (SCRUM-81), vidéo de secours (SCRUM-82), répétition en conditions réelles (SCRUM-83).

## Pièges

- `DEMO_PASSWORD` est tiré au hasard, trop long pour un téléphone. En changer demande `node infra/k8s.mjs --vider` : les comptes déjà créés gardent l'ancien.
- Client et cuisine dans le même navigateur partagent la connexion : la cuisine va en navigation privée.
- Après une charge, `catalog` met 2 à 3 minutes à revenir à 2 pods. Ne pas relancer avant, sinon la montée ne se voit pas.
- Une connexion dure 2 heures.
