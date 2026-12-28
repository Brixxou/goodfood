# Texte de la soutenance

Ce que chacun dit, diapo par diapo. À dire avec ses mots : le jury entend tout de suite une lecture. Le déroulé précis de la démo est dans [demo.md](demo.md).

## GoodFood

**Nathan, 0:00 à 0:20.**

Bonjour. On va vous présenter GoodFood, la commande en ligne d’une franchise de 150 restaurants. On est trois : Kevin, Damien et moi, Nathan.

## Trois personnes, trois écrans, une seule commande

**Nathan, 0:20 à 0:45.**

Une commande passe par trois personnes. Le client commande et paie sur le site, la cuisine la prépare, le livreur l’apporte avec un itinéraire. Vous verrez les trois écrans en vrai dans la démo.

## L’architecture prévue : dix services

**Nathan, 0:45 à 1:45.**

Au bloc 1, on avait prévu dix micro-services, répartis en trois technologies. La passerelle est la seule entrée. Les services se parlent par des événements, avec RabbitMQ. L’idée de départ était de séparer ce qui change et ce qui grossit : tout le monde regarde les menus, peu de gens commandent.

## L’architecture qui tourne : quatre services

**Damien, 1:45 à 2:30.**

Voici ce qui tourne vraiment. Quatre services : les comptes, le catalogue, les commandes et la livraison. order demande les prix à catalog, donc personne ne peut tricher sur le prix. Entre order et delivery, il n’y a aucun appel direct : tout passe par des événements dans RabbitMQ. Et chaque service a son propre compte dans la base : il ne peut pas lire les tables des autres.

## Trois technologies, chacune choisie pour son service

**Damien, 2:30 à 3:15.**

Trois technologies étaient demandées. On a choisi chacune pour une raison. NestJS là où il faut de la rigueur, Rust pour le service qu’on doit multiplier, Python pour celui qui parle avec l’extérieur. Ce qui permet de mélanger trois langages, ce sont les contrats : le format de chaque échange est écrit, et vérifié à chaque modification.

## Ce qui a changé, et pourquoi

**Kevin, 3:15 à 4:30.**

On avait prévu dix services, on en livre quatre. L’équipe a changé depuis le bloc 1, et les compétences aussi. On a préféré couvrir tout le parcours, de la commande à la livraison, avec des services finis, testés et mis à l’échelle. Le reste n’est pas perdu : un service de notifications, par exemple, n’aurait qu’à écouter les événements qui existent déjà. Le reste du système ne changerait pas.

## Démo

**4:30 à 13:45. Laisser cette diapo pendant qu’on passe sur les vrais écrans.**

Le texte de chaque étape est dans docs/soutenance/demo.md. En cas de problème, pas plus de 20 secondes de réparation : passer à la solution de secours.

## De 2 à 6 pods en 82 secondes, sans une erreur

**Nathan, 13:45 à 14:00.**

Si le résultat vient d’être montré en direct, passer vite : « Voici la même chose pendant une répétition. » Si la démo de charge n’a pas marché, c’est la diapo de secours : seul catalog s’est agrandi, les autres services sont restés à un pod.

## Politique de sécurité

**Damien, 14:00 à 15:15.**

On a une politique écrite, et chaque règle renvoie au fichier qui la prouve. Le plus important : le serveur ne fait jamais confiance au navigateur, ni pour le prix, ni pour le rôle. Pour vérifier que nos contrôles marchent, on a piégé une copie du projet avec trois failles : les trois ont été trouvées. Ce qui manque est écrit aussi, à commencer par le HTTPS, parce que la démo est en local.

## Politique de qualité : la même règle pour les 3 langages

**Kevin, 15:15 à 16:15.**

Notre règle est dans le code, donc personne ne peut la baisser en douce. La première analyse n’était pas bonne : D en sécurité, C en fiabilité, 15 alertes. Elle a trouvé de vrais défauts. Par exemple, delivery pouvait garder ses connexions ouvertes à l’arrêt. On les a corrigés, et on est à A partout. Un point honnête : la version gratuite ne cherche pas les injections SQL, donc ce A ne les couvre pas.

## Politique de tests : avec une vraie base et de vrais messages

**Damien, 16:15 à 17:15.**

Notre principe : on teste ce que l’utilisateur verrait, avec une vraie base et un vrai RabbitMQ. C’est un peu plus lent, mais ça trouve les vraies erreurs. On teste autant les échecs que les cas normaux : paiement refusé, jeton trafiqué, message reçu deux fois. catalog est à 79 %, parce que les lignes qui manquent sont surtout celles du démarrage.

## À chaque modification, tout est revérifié

**Nathan, 17:15 à 18:00.**

À chaque pull request, GitHub relance tout : les tests, les parcours dans un navigateur, SonarQube, la recherche de failles. Le plus intéressant est le dernier : la CI crée un cluster Kubernetes neuf, y déploie tout, et lance le même test de charge que tout à l’heure. Ce qu’il nous manque, c’est le déploiement automatique, parce qu’on n’a pas de serveur de production.

## Ce qu’on ferait ensuite, dans cet ordre

**Kevin, 18:00 à 19:30.**

On a classé la suite par ordre de risque. D’abord ce qui est indispensable avant de vrais clients : le HTTPS, un réseau plus fermé, et pouvoir annuler un jeton volé. Ensuite ce qui permet de tenir : aujourd’hui la base n’a qu’un exemplaire, et on n’a pas de tableau de bord. Enfin, les services qu’on avait prévus au bloc 1. Ils écouteront les événements qui existent déjà.

## Ce que vous avez vu tourner

**Nathan, 19:30 à 20:00.**

Trois technologies, deux applications, un cluster : tout ce que vous avez vu tourner est dans le dépôt, avec ses tests et ses limites écrites. Merci, on est prêts pour vos questions.

## Pourquoi rien n’est perdu quand un service tombe

**Diapo pour les questions, à ne pas présenter d’office.**

Cette technique s’appelle « transactional outbox ». Sans elle, on pourrait enregistrer un paiement puis tomber en panne avant d’avoir prévenu la livraison : le client aurait payé pour rien. Un message peut partir deux fois, mais jamais zéro fois. C’est pour ça que delivery note les identifiants déjà reçus.
