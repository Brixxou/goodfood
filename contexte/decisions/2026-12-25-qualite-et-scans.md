---
titre: Mesure de la qualité et contrôles de sécurité
statut: acceptee
date: 2026-12-25
---

## Contexte

Le jury attend un bon score SonarQube et des politiques qui décrivent la réalité. Le code est en 3 langages, et 3 personnes doivent pouvoir refaire la mesure.

## Choix

- SonarQube Community tourne dans Docker, lancé par une commande, sur le poste comme dans la CI. SonarQube Cloud aurait demandé un compte partagé et un jeton à garder dans GitHub.
- L'analyseur Rust officiel de SonarSource est ajouté à l'image, avec son empreinte vérifiée : la version Community ne le contient pas.
- La quality gate porte sur tout le code. Celle fournie par défaut ne regarde que le code récent : elle aurait pu passer malgré d'anciens défauts.
- La couverture est exigée sur les 4 services, à 80 %. Les applications sont vérifiées par des parcours complets.
- Gitleaks cherche les secrets, Trivy les failles. Seules les failles graves qui ont un correctif bloquent : une vérification qui échoue sans qu'on puisse rien y faire finit par être ignorée.

## Conséquences

- Chaque mesure de la CI repart d'un SonarQube vide : pas de courbe d'évolution. Sur un poste, l'historique est gardé.
- Une faille publiée dans la nuit peut faire échouer une pull request qui n'y est pour rien. Il faut alors mettre à jour la dépendance, ou l'écarter dans `.trivyignore.yaml` avec une raison et une date de fin.
- Les images officielles de PostgreSQL, RabbitMQ et Traefik ont des failles que nous ne pouvons pas corriger. Elles sont comptées et affichées, sans bloquer.
