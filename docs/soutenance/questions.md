# Questions probables

Une fiche par service, puis les questions sur l'ensemble. Chacun doit pouvoir répondre sur les 4 services, pas seulement sur le sien. Réponds en deux phrases, puis montre le fichier si on te le demande.

Si tu ne sais pas : « Je ne sais pas, mais je regarderais ici », puis ouvre le bon fichier. N'invente rien.

## `auth` : comptes et connexions

NestJS, TypeScript. Crée les comptes, vérifie les mots de passe, signe les jetons. Code : [`services/auth/src`](../../services/auth/src).

| Question | Réponse |
|---|---|
| Comment sont gardés les mots de passe ? | Hachés avec Argon2id, au réglage minimal de l'OWASP. Même avec la base, on ne peut pas les relire. |
| Comment les autres services savent qui appelle ? | `auth` signe un jeton JWT avec une clé privée (ES256). Les autres le vérifient avec la clé publique, sans appeler `auth`. |
| Que se passe-t-il si `auth` tombe ? | On ne peut plus se connecter, mais ceux qui le sont déjà continuent : leur jeton est vérifié sans `auth`. |
| Peut-on annuler un jeton volé ? | Non, il vaut 2 heures. C'est une limite connue : il faudrait un jeton court et un jeton de renouvellement qu'on peut annuler. |
| Comment empêchez-vous d'essayer tous les mots de passe ? | 20 essais par minute et par adresse. Un compte inconnu et un mauvais mot de passe donnent la même réponse, dans le même temps. |
| Pourquoi un seul pod ? | Ce compteur d'essais est en mémoire : avec 2 pods, chacun compterait de son côté. Un compteur partagé, dans Redis par exemple, réglerait ça. |
| Un client peut-il devenir admin ? | Non. L'inscription crée toujours un client, et tout champ inattendu est refusé. |

## `order` : commandes et paiement

NestJS, TypeScript. Prend les commandes, simule le paiement, fait avancer les étapes, envoie le suivi en direct. Code : [`services/order/src`](../../services/order/src).

| Question | Réponse |
|---|---|
| Peut-on tricher sur le prix ? | Non. Le navigateur n'envoie que des plats et des quantités. `order` demande les prix à `catalog` et calcule le total. |
| Que se passe-t-il si on clique deux fois sur Payer ? | Un seul débit. Chaque essai porte une clé d'idempotence : la rejouer rend la même réponse. |
| Et si RabbitMQ est en panne au moment du paiement ? | La commande et l'événement sont écrits dans la même transaction, l'événement dans une table `outbox`. Il part quand RabbitMQ revient. |
| Pourquoi ne pas appeler `delivery` directement ? | Si `delivery` était en panne, on ne pourrait plus payer. Avec un événement, il rattrape son retard. C'est la panne de la démo. |
| Et si `catalog` est en panne ? | On ne peut pas passer de nouvelle commande, car le prix vient de lui. Il a 2 pods au minimum pour ça. |
| Comment marche le suivi en direct ? | Avec des Server-Sent Events : le serveur pousse les changements. Une seule requête SQL par seconde, quel que soit le nombre de clients. |
| Pourquoi pas des WebSockets ? | Le client écoute seulement, il n'envoie rien. Les Server-Sent Events suffisent et passent par du HTTP normal. |
| Pourquoi le paiement n'est pas un service à part ? | Il est simulé et ne sert qu'à la commande. Avec une vraie banque, on le sortirait : il aurait ses propres règles de sécurité. |

## `catalog` : restaurants et menus

Rust, avec Axum. Donne la liste des 150 restaurants et leurs menus. C'est le service qu'on met à l'échelle. Code : [`services/catalog/src`](../../services/catalog/src).

| Question | Réponse |
|---|---|
| Pourquoi Rust ? | Il démarre presque tout de suite et prend environ 2 Mo de mémoire par pod dans notre cluster. C'est ce qu'il faut pour un service qu'on multiplie. |
| Pourquoi seulement ce service ? | Tout le monde regarde les menus, peu de gens commandent. Et il ne garde rien en mémoire : on peut le multiplier sans risque. |
| Comment Kubernetes décide d'ajouter un pod ? | Un HorizontalPodAutoscaler mesure le processeur. Au-delà de 60 % de ce que le pod demande, il ajoute des pods, de 2 à 8. |
| Ces réglages sont-ils réalistes ? | Non, ils sont réglés pour réagir pendant la démo : chaque pod ne demande qu'un vingtième de processeur. En production, on partirait des vraies mesures. |
| Pourquoi 8 au maximum ? | Chaque pod ouvre 5 connexions à PostgreSQL, qui en accepte 100 pour tout le monde. |
| Pourquoi pas de cache ? | 95 % des réponses arrivent en moins de 1,5 ms sans cache. En ajouter un serait une complication pour rien. |
| Pourquoi sa couverture est plus basse, 79 % ? | Les lignes non couvertes sont surtout celles du démarrage. Le test de l'environnement complet les fait tourner, sans les compter. |
| Rust protège contre quoi ? | Le compilateur refuse les accès mémoire interdits et les accès concurrents dangereux. Il ne protège pas des erreurs de logique : d'où les tests. |

## `delivery` : courses et itinéraires

Python, avec FastAPI. Crée les courses, les donne aux livreurs, calcule le trajet. Code : [`services/delivery/delivery`](../../services/delivery/delivery).

| Question | Réponse |
|---|---|
| Quand une course est-elle créée ? | Quand `delivery` reçoit l'événement « paiement réussi ». Elle devient visible quand la cuisine a terminé. |
| Et si l'événement arrive deux fois, ou dans le désordre ? | Rien ne change. Chaque événement a un identifiant déjà noté, et la course attend que les deux soient là. |
| Et si deux livreurs prennent la même course ? | La ligne est verrouillée en base : le premier l'obtient, le second voit « Un autre livreur a pris cette course ». |
| D'où vient l'itinéraire ? | De la Géoplateforme de l'IGN, un service public français, gratuit et sans clé. Notre service lui envoie l'adresse, jamais le nom du client. |
| Et si l'IGN ne répond pas ? | Si l'adresse est connue mais pas le trajet, on donne une estimation en ligne droite. Sans adresse, le livreur garde le bouton vers Google Maps. |
| Le livreur est-il suivi en direct ? | Non. Le client voit « En route », pas une position. Ce serait un choix à faire avec la question des données personnelles. |
| Pourquoi Python ? | Il attend surtout des réponses extérieures : messages et cartes. FastAPI gère bien cette attente et vérifie les données reçues. |

## L'architecture et les écarts

| Question | Réponse |
|---|---|
| Vous aviez prévu 10 services. Pourquoi 4 ? | L'équipe et ses compétences ont changé depuis le bloc 1. Quatre services complets, testés et mis à l'échelle valent mieux que dix à moitié faits. |
| Le sujet demandait tous les micro-services. | C'est l'écart le plus important, et nous l'assumons. Les 4 services couvrent tout le parcours, de la commande à la livraison. Réservation, franchise, notifications, clients et analyse sont dans notre backlog. |
| Est-ce vraiment des micro-services ? | Oui : chacun a son langage, son schéma de base avec son propre compte, son image et son déploiement. On vient d'en couper un sans arrêter les autres. |
| Une seule base pour tout le monde ? | Un seul serveur PostgreSQL, mais un schéma et un compte par service. Aucun ne peut lire les tables d'un autre. En production, on séparerait les serveurs les plus chargés. |
| Comment ajouter les notifications demain ? | Un nouveau service écoute les événements qui existent déjà, comme « paiement réussi ». `order` ne change pas. |
| Pourquoi 3 langages ? | C'était demandé. Ça prouve que les services ne se parlent que par leurs contrats. Pour une vraie petite équipe, on conseillerait 1 ou 2 langages. |
| Kubernetes, n'est-ce pas trop pour 150 restaurants ? | Pour ce trafic, plusieurs solutions plus simples suffiraient. Il nous sert à agrandir un seul service et à relancer ce qui tombe, et il était demandé. |
| Comment évitez-vous que deux services ne se comprennent plus ? | Les échanges sont écrits dans [`contrats/`](../../contrats), et la CI compare les vraies réponses à ces contrats. |
| Que se passe-t-il si PostgreSQL tombe ? | Kubernetes le relance avec ses données. Mesuré le 24/12/2026 : 1,6 seconde de coupure. En production, il faudrait une copie prête à prendre le relais. |

## La qualité, la sécurité et les tests

| Question | Réponse |
|---|---|
| Votre score SonarQube, c'est du vrai code ? | Oui, tout le code, pas seulement le récent. La première analyse donnait D en sécurité et C en fiabilité, avec 15 alertes. Les vrais défauts sont corrigés, et deux règles sont écartées pour nos scripts, avec leur raison écrite. |
| Pourquoi 93,9 % et pas 100 % ? | Le reste est surtout du code de démarrage et de panne rare. On demande 80 % au moins, et on teste d'abord les règles métier. |
| Que fait la CI ? | À chaque pull request : tests des services, contrats, parcours dans un navigateur, SonarQube, recherche de secrets et de failles, puis un vrai Minikube avec le test de charge. |
| Et le déploiement continu ? | La CI déploie sur un cluster neuf à chaque fois, mais il n'y a pas de serveur de production. L'étape suivante serait de publier les images et de déployer après chaque fusion. |
| Pourquoi pas de HTTPS ? | La démo est en local. En production, Traefik porterait le certificat. C'est notre première amélioration. |
| Avez-vous des failles connues ? | Aucune grave avec un correctif dans notre code et nos images. Les images officielles en ont : 33 dans PostgreSQL, 3 dans RabbitMQ, 3 dans Traefik, comptées le 25/12/2026. |
| Comment surveillez-vous en production ? | C'est un manque. On a les sondes de Kubernetes et les journaux, pas de tableau de bord. Prometheus et Grafana sont prévus dans la cible. |
| Avez-vous utilisé une IA ? | Oui, Claude Code, et le dépôt le montre. Les choix, avec leurs raisons, sont dans [`contexte/decisions/`](../../contexte/decisions). |
