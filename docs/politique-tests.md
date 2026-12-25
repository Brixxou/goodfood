# Politique de tests

## Le principe

On teste ce que l'utilisateur ou un autre service verrait, avec une vraie base PostgreSQL et un vrai RabbitMQ. On ne remplace que ce qui est extérieur au projet ou au service testé. Ces tests sont un peu plus lents que des tests unitaires, mais ils trouvent les erreurs de SQL, de droits et de messages, là où sont les vrais risques.

Tout tourne dans la CI, à chaque pull request.

## Les types de tests

| Type | Question posée | Exemple | Nombre |
|---|---|---|---|
| Service | Chaque service respecte-t-il ses règles ? | [deux paiements simultanés ne débitent qu'une fois](../services/order/test/order.test.ts) | 38 |
| Contrat | Les services parlent-ils la même langue ? | [les vraies réponses sont comparées aux contrats](../contrats/passerelle.test.mjs) | 10 |
| Parcours | Une personne arrive-t-elle au bout ? | [du choix du restaurant à la livraison](../apps/web/e2e/commande.spec.ts) | 10 |
| Charge | Le cluster s'agrandit-il sans erreur ? | [scénario k6](../infra/k8s/charge/scenario.js) | 1 |
| Sécurité | Une faille ou un secret est-il entré ? | [`infra/securite.mjs`](../infra/securite.mjs) | voir la [politique de sécurité](politique-securite.md) |

Les cas d'échec comptent autant que les cas normaux : paiement refusé, jeton trafiqué, service `catalog` coupé, téléphone sans réseau, message reçu deux fois ou dans le désordre.

## Résultats du 25/12/2026

| Tests de service | Réussis | Lignes couvertes |
|---|---|---|
| `auth` (NestJS) | 9 sur 9 | 95 % |
| `order` (NestJS) | 10 sur 10 | 97 % |
| `catalog` (Rust) | 11 sur 11 | 79 % |
| `delivery` (FastAPI) | 8 sur 8 | 95 % |

Dans `catalog`, les lignes non couvertes sont surtout celles du démarrage, dans `main.rs`. Le test de l'environnement complet les fait tourner, sans les compter.

**Charge**, mesurée le 24/12/2026 sur Minikube : 118 498 requêtes en 4 minutes, aucune erreur, 95 % des réponses en moins de 1,5 ms. `catalog` est passé de 2 à 8 pods, puis est revenu à 2.

**Pannes**, essayées à la main le 24/12/2026 dans le cluster :

| Panne provoquée | Ce qui se passe |
|---|---|
| un pod de `catalog` supprimé en pleine charge | aucune requête perdue |
| `delivery` arrêté | on peut toujours commander et payer ; la course apparaît 4 secondes après son retour |
| PostgreSQL supprimé | 1,6 seconde de coupure, aucune donnée perdue |

## Les lancer

```bash
node infra/qualite.mjs
```

pour les 4 services avec leur couverture. Les autres commandes sont dans [`CLAUDE.md`](../CLAUDE.md), partie « Vérifier ».

## Quand ajouter un test

- Une règle métier nouvelle vient avec son test, et un test du cas refusé.
- Un bug corrigé vient avec un test qui échouait avant la correction.
- Un test instable se répare ou se supprime. On ne le relance pas jusqu'à ce qu'il passe.

## Limites

- L'application mobile est testée dans sa version navigateur. Le GPS, le trousseau et l'ouverture de l'appli de navigation se vérifient à la main sur un téléphone.
- Les pannes du cluster ne sont pas rejouées automatiquement.
- La charge est mesurée sur une seule machine : elle prouve que le cluster réagit, pas combien de clients une vraie production tiendrait.
