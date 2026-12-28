# Déroulé de la démo

La démo dure 9 min 30, au milieu des 20 minutes de la soutenance. Trois personnes parlent, une seule touche au clavier à la fois.

| Minute de la soutenance | Partie | Qui parle |
|---|---|---|
| 0:00 à 1:45 | Le besoin, puis l'architecture prévue | Nathan |
| 1:45 à 3:15 | L'architecture réelle et les 3 technologies | Damien |
| 3:15 à 4:30 | Les écarts et leurs raisons | Kevin |
| **4:30 à 14:00** | **Démo** | **Kevin 3 min, Damien 2 min, Nathan 4 min 15** |
| 14:00 à 15:15 | Sécurité | Damien |
| 15:15 à 16:15 | Qualité | Kevin |
| 16:15 à 17:15 | Tests | Damien |
| 17:15 à 18:00 | Intégration continue | Nathan |
| 18:00 à 19:30 | Améliorations | Kevin |
| 19:30 à 20:00 | Conclusion | Nathan |

Au total, environ 7 minutes chacun pour Nathan et Kevin, 6 pour Damien. Le texte de chacun est dans [texte.md](texte.md) et dans les notes des diapos.

## Avant

### La veille

1. Mets le dépôt à jour (`git pull`) sur l'ordinateur de démo, puis ne touche plus au code.
2. Choisis un mot de passe facile à taper, d'au moins 12 caractères, et écris-le dans `DEMO_PASSWORD` du fichier `.env`. Celui créé au hasard est trop long pour un téléphone.
3. Déploie sur un cluster vide, sinon l'ancien mot de passe reste :

```bash
node infra/k8s.mjs --vider
```

4. Joue la démo en entier, avec le vrai téléphone.

### Une heure avant

1. Relie l'ordinateur et le téléphone au même réseau. Le partage de connexion d'un autre téléphone évite le Wi-Fi de l'école, qui isole souvent les appareils.
2. Démarre le cluster. La commande ne reconstruit que ce qui a changé :

```bash
node infra/k8s.mjs
```

3. Lance l'application du livreur (`npm start` dans `apps/livreur`) et ouvre-la sur le téléphone.
4. Remets tout à zéro et vérifie. **Toutes les lignes doivent être cochées** :

```bash
node infra/demo.mjs
```

5. Connecte les 3 écrans. Une connexion dure 2 heures.

| Écran | Compte | Page |
|---|---|---|
| Fenêtre 1, le client | `client@goodfood.demo` | http://localhost:8080 |
| Fenêtre 2, **en navigation privée**, la cuisine | `cuisine@goodfood.demo` | http://localhost:8080/cuisine |
| Téléphone, le livreur | `livreur@goodfood.demo` | Courses à prendre |

6. Ouvre un terminal en gros caractères, dans le dossier du projet. Tape une fois chaque commande de la démo pour l'avoir dans l'historique, puis relance `node infra/demo.mjs`.
7. Garde la vidéo de secours ouverte dans un onglet. Coupe les notifications, branche le chargeur.

## Pendant

Le temps est compté depuis le début de la démo.

### 1. Le cluster et la charge (0:00, 45 secondes, Nathan)

```bash
kubectl --context goodfood -n goodfood get pods
```

« Voici le système en marche dans Kubernetes : nos 4 services, le site, la passerelle, la base et RabbitMQ. `catalog` a 2 pods. »

```bash
node infra/charge.mjs
```

« Je lance maintenant un test de charge de 4 minutes, 600 requêtes par seconde sur le catalogue. On fait la démo pendant ce temps, et on regarde le résultat à la fin. »

### 2. Commander, et un paiement refusé (0:45, 2 minutes, Kevin)

1. Fenêtre client : ville `Paris`, restaurant **Centre**.
2. Ajoute 2 burgers maison et une limonade, puis **Commander**.
3. Adresse : `10 rue de Rivoli`, `75004`, `Paris`. Puis **Continuer vers le paiement**.
4. Choisis **Carte refusée** et paie. Le message est « Le paiement a été refusé. Vous n'avez pas été débité. »
5. Montre la fenêtre cuisine : elle est vide.

« Le prix affiché vient du serveur, pas du navigateur. La banque refuse : le client n'est pas débité, la cuisine ne voit rien, et la commande l'attend : il peut réessayer. »

### 3. Payer et préparer (2:45, 1 minute, Kevin)

1. Choisis **Carte acceptée** et paie.
2. Fenêtre cuisine : **Commencer**, puis **C'est prêt**. Mets les deux fenêtres côte à côte.

« Le client voit chaque étape sans recharger la page. Quand la cuisine dit que c'est prêt, un événement part dans RabbitMQ. »

### 4. Livrer (3:45, 2 minutes, Damien)

1. Téléphone : la course est apparue. **Prendre la course**.
2. Montre la carte, le trajet, la distance et la durée. Montre aussi **Ouvrir dans Google Maps**, sans appuyer.
3. **J'ai la commande** : l'écran du client passe à « En route ».
4. **Commande remise**, puis **Oui, remise** : le client voit « Bon appétit ! ».

« L'itinéraire est calculé par notre service `delivery`, avec les données de l'IGN. Seule l'adresse est envoyée, jamais le nom du client. Si deux livreurs prennent la même course, un seul l'obtient. »

### 5. La panne (5:45, 2 min 15, Nathan)

```bash
kubectl --context goodfood -n goodfood scale deployment/delivery --replicas=0
```

« Je coupe le service de livraison. Le téléphone affiche "Connexion perdue". Est-ce qu'on peut encore commander ? »

Kevin passe une seconde commande, la paie, et la cuisine la prépare. Pendant ce temps :

```bash
kubectl --context goodfood -n goodfood exec rabbitmq-0 -- rabbitmqctl -q list_queues name messages
```

« La commande est payée et prête. Les messages pour la livraison attendent dans `delivery.commandes`. » Le nombre affiché peut être 1 ou 2, selon que la cuisine a terminé.

```bash
kubectl --context goodfood -n goodfood scale deployment/delivery --replicas=1
```

« Je le rallume. Personne ne ressaisit rien. » La course arrive sur le téléphone en 10 secondes environ.

### 6. Le résultat de la charge (8:00, 1 min 15, Nathan)

```bash
node infra/charge.mjs --resultat
```

« Pendant qu'on parlait, `catalog` est passé de 2 à (nombre affiché) pods, et il redescend. Aucune requête en erreur. Les autres services sont restés à 1 pod : on n'agrandit que ce qui est chargé. C'est tout l'intérêt des micro-services. »

Lis les chiffres affichés : le nombre de pods dépend de l'ordinateur. Nous avons mesuré jusqu'à 8 le 24/12/2026 et 6 le 28/12/2026. Le premier pod s'ajoute au bout d'une minute environ.

## Si quelque chose casse

Ne répare pas plus de 20 secondes devant le jury. Dis ce qui se passe et prends la solution de secours.

| Problème | Solution |
|---|---|
| Le téléphone ne trouve pas le serveur | La même application dans un navigateur : `npm run web` dans `apps/livreur`, puis http://localhost:8090. À mettre en route avant, par précaution. |
| « Le trajet n'a pas pu être calculé » | Pas d'Internet dans le cluster. Montrer **Ouvrir dans Google Maps** sur le téléphone, puis continuer : la livraison marche sans la carte. |
| Le livreur est déconnecté | Ses 2 heures sont passées : se reconnecter. |
| La connexion répond « trop d'essais » | 20 essais par minute au plus : attendre une minute. |
| Aucun pod ne s'ajoute | Montrer `kubectl --context goodfood -n goodfood get hpa`, puis la diapo « De 2 à 6 pods en 82 secondes ». |
| Les diapos ne s'ouvrent pas | Le PDF, qui marche sans Internet : [diapos.pdf](diapos.pdf). |
| Le cluster ne répond plus | La vidéo de secours. |

Pour tout recommencer à zéro entre deux répétitions, en 30 secondes :

```bash
node infra/demo.mjs
```

Si elle dit que `catalog` a encore trop de pods, attends 2 à 3 minutes : c'est la redescente après la charge.
