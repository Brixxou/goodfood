# Politique de sécurité

Ce document décrit ce qui est en place dans le code, avec le fichier qui le prouve. Ce qui manque est dit à la fin.

## Comptes et accès

| Règle | Où |
|---|---|
| Les mots de passe sont hachés avec Argon2id, au réglage minimal conseillé par l'OWASP. Ils font entre 12 et 128 caractères. | [`comptes.service.ts`](../services/auth/src/comptes.service.ts), [`comptes.controller.ts`](../services/auth/src/comptes.controller.ts) |
| Un mauvais mot de passe et un compte inconnu donnent la même réponse, avec le même calcul : on ne peut pas deviner qui a un compte. | [`comptes.service.ts`](../services/auth/src/comptes.service.ts) |
| 20 essais de connexion par minute et par adresse, puis refus. | [`app.ts`](../services/auth/src/app.ts) |
| La connexion donne un jeton signé (ES256) valable 2 heures. Seul `auth` a la clé privée. Les autres services vérifient avec la clé publique. | [`jetons.ts`](../services/auth/src/jetons.ts) |
| Une inscription crée toujours un client. Personne ne choisit son rôle. | [`comptes.service.ts`](../services/auth/src/comptes.service.ts) |
| Chaque route protégée vérifie le jeton et le rôle. La commande de quelqu'un d'autre répond « introuvable », pour ne pas confirmer qu'elle existe. | [`order`](../services/order/src/jetons.ts), [`delivery`](../services/delivery/delivery/jetons.py) |
| Sur le site, le jeton est dans un cookie que le JavaScript ne peut pas lire. Sur le téléphone, il est dans le trousseau chiffré. | [`actions.ts`](../apps/web/src/actions.ts), [`coffre.ts`](../apps/livreur/src/coffre.ts) |

## Données reçues

- Tout ce qui entre est vérifié : types, longueurs, et refus des champs inconnus ([`app.ts`](../services/order/src/app.ts), [`modeles.py`](../services/delivery/delivery/modeles.py)).
- Les prix et le total sont calculés par le serveur. Le client n'envoie que des plats et des quantités ([contrat](../contrats/order.yaml)).
- Les valeurs passent en paramètres des requêtes SQL, jamais dans leur texte.
- Payer deux fois la même commande ne débite qu'une fois ([test](../services/order/test/order.test.ts)).
- Un autre site ne peut pas afficher le nôtre dans une page piégée ([`next.config.ts`](../apps/web/next.config.ts)).

## Infrastructure

- Une seule entrée publique, Traefik. Les bases, RabbitMQ et les routes de santé ne sont pas publiés ([Compose](../infra/traefik/routes.yaml), [Kubernetes](../infra/k8s/passerelle.yaml)).
- Chaque service a son compte PostgreSQL et son schéma : il ne peut pas lire les tables d'un autre ([`infra/postgres`](../infra/postgres)).
- Dans le cluster, les conteneurs tournent sans droits root, sans privilèges et sur un disque en lecture seule ([`applications.yaml`](../infra/k8s/commun/applications.yaml), [`postgres.yaml`](../infra/k8s/postgres.yaml)).
- Nos images ne contiennent ni `npm` ni `pip` et reçoivent les correctifs d'Alpine à la construction.
- Aucun secret dans le dépôt. Ils sont tirés au hasard dans `.env`, ignoré par git, puis copiés dans un Secret Kubernetes ([`env.mjs`](../infra/env.mjs)).

## Contrôles automatiques

`node infra/securite.mjs --images` tourne à chaque pull request, à chaque fusion et chaque lundi ([`qualite.yml`](../.github/workflows/qualite.yml)).

| Contrôle | Outil | Fait échouer la vérification |
|---|---|---|
| Secrets, dans tout l'historique git | Gitleaks | dès qu'un secret est trouvé |
| Dépendances des 4 services et des 2 applications | Trivy | faille HIGH ou CRITICAL qui a un correctif |
| Dockerfiles et manifestes Kubernetes | Trivy | mauvais réglage HIGH ou CRITICAL |
| Nos 5 images | Trivy | faille HIGH ou CRITICAL qui a un correctif |
| Images de PostgreSQL, RabbitMQ et Traefik | Trivy | jamais : les failles sont comptées et affichées |

Le contrôle a été essayé sur une copie du dépôt où nous avions ajouté une fausse clé AWS, une vieille version de `lodash` et un conteneur privilégié : les trois ont été trouvés.

## Quand une faille est trouvée

1. On met à jour la dépendance ou l'image, dans une pull request.
2. Si la faille ne nous touche pas, on l'écarte dans [`.trivyignore.yaml`](../.trivyignore.yaml), avec la raison et une date de fin. Il n'y en a aucune aujourd'hui.
3. Si un secret a été publié, on le remplace d'abord. L'effacer de git ne suffit pas.

## Ce qui manque

- **Pas de HTTPS** : la démo tourne en local. En production, Traefik porterait le certificat. Le cookie est déjà prêt : il devient `Secure` dès que la connexion est chiffrée.
- **Images officielles** : le 25/12/2026, Trivy y trouve des failles graves déjà corrigées en amont (33 dans PostgreSQL, 3 dans RabbitMQ, 3 dans Traefik). Celles de PostgreSQL viennent surtout de `gosu`, un petit programme de démarrage qui ne sert pas dans notre cluster. Ces images ne sont pas joignables de l'extérieur, sauf Traefik. Il faut prendre leur nouvelle version quand elle sort.
- **Réseau du cluster** : les pods peuvent tous se parler. Des NetworkPolicies limiteraient chaque service à ce dont il a besoin.
- **Jetons** : on ne peut pas annuler un jeton avant ses 2 heures. La limite d'essais est gardée en mémoire, donc `auth` reste à un seul pod.
- **Injections** : nos outils gratuits ne les cherchent pas dans le code. La règle des paramètres SQL et l'échappement automatique de React protègent, mais seule la relecture vérifie qu'on les respecte.
- **Politique de contenu (CSP)** : le site n'en a pas encore.
