---
name: chantier
description: Ouvre, reprend ou fait le point sur un chantier du projet. À utiliser avant de commencer à coder une fonctionnalité, quand on demande sur quoi travailler, ou pour reprendre le travail d'un autre compte Claude.
argument-hint: "[numéro ou nom du chantier]"
---

Demande : $ARGUMENTS

Pars de l'état injecté au démarrage. S'il a plus de quelques heures, relance `node .claude/hooks/demarrage.mjs`, qui refait aussi le git fetch.

**Sans chantier précisé** : propose le plus utile parmi ceux que personne n'a pris, avec la raison. Les exigences éliminatoires de `contexte/projet.md` passent avant le reste.

**Chantier déjà en cours sur une autre branche** : c'est une reprise. Bascule sur cette branche et mets-la à jour. Lis le fichier du chantier, puis compare « Fait et vérifié » au code en relançant ses vérifications, car la session précédente a pu être coupée au milieu. Si le dernier commit date de moins d'une heure, quelqu'un y travaille peut-être encore : demande avant de continuer.

**Chantier à commencer** : crée une branche depuis `origin/main` (en session cloud, garde la branche imposée), puis remplis `statut: en-cours`, `branche` avec le nom exact, `pris_par` et `maj`. Passe le ticket Jira « En cours » si le connecteur Atlassian est là. Commite et pousse ce seul changement tout de suite : c'est ce qui prévient les autres comptes que le chantier est pris.

**Nouveau chantier** : copie `contexte/chantiers/_modele.md`. S'il est trop gros pour une pull request relisible, découpe-le. Deux chantiers menés en parallèle ne doivent pas modifier les mêmes fichiers ; ce qu'ils partagent, comme un contrat d'API, se fusionne d'abord.
