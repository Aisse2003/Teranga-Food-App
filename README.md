# Teranga Food

Plateforme de découverte, de réservation, de commande et de livraison de repas à Dakar.

## Lancer la démonstration sous Windows

1. Installez Node.js 22 ou plus récent : https://nodejs.org
2. Double-cliquez sur `DEMARRER.bat`. La première fois, l'installation prend une à deux minutes.
3. Les quatre applications s'ouvrent, chacune dans sa fenêtre. Si vous en fermez une, rouvrez-la avec `1-CLIENT.bat`, `2-RESTAURANT.bat`, `3-LIVREUR.bat` ou `4-ADMINISTRATION.bat`.

Sur Mac ou Linux, ou dans un terminal : `cd server`, `npm install`, puis `npm run dev`.

`REMETTRE-A-ZERO.bat` efface vos essais et recrée une semaine d'activité fictive. À faire le matin d'une présentation.

## Comptes de démonstration

Ils s'affichent sur chaque écran de connexion. Mot de passe commun : `demo1234`

| Espace | Compte | Téléphone |
|---|---|---|
| Client | Aïssatou Diop | 77 000 04 00 |
| Restaurant | Awa Ndiaye, gérante de La Marmite d'Awa | 77 000 01 00 |
| Restaurant | Khady Sow, commandes | 77 000 01 01 |
| Restaurant | Modou Fall, Dibiterie Baobab Rouge | 77 000 01 10 |
| Livreur | Moussa Sarr | 77 000 02 00 |
| Livreur | Ousmane Thiam | 77 000 02 01 |
| Administration | Mariama Bâ, administratrice | 77 000 03 00 |
| Administration | Serigne Gueye, finances | 77 000 03 01 |

## Dossiers

- `server` : API Node.js (Fastify) et base PostgreSQL. Sert aussi les sites déjà construits (`server/sites`) et les photos.
- `mobile` : applications client et livreur, React Native (Expo).
- `web` : sites React indépendants. `restaurant` et `admin` sont construits séparément : le code de l'administration n'est jamais envoyé aux restaurants. `commun` contient les composants partagés, `carte` la carte, `accueil` la page d'accueil publique.

## Une icône par application

Double-cliquez une fois sur `INSTALLER-LES-ICONES.bat`. Quatre icônes apparaissent sur le Bureau et dans le menu Démarrer. Chacune démarre la plateforme si besoin, puis ouvre son application. Si vous déplacez le dossier, relancez ce fichier. Pour tout arrêter, fermez la fenêtre noire réduite dans la barre des tâches.

## Adresses

| Application | Adresse |
|---|---|
| Client | http://localhost:4000/client/ |
| Livreur | http://localhost:4000/livreur/ |
| Restaurant | http://localhost:4000/restaurant/ |
| Administration | http://localhost:4000/admin/ |

http://localhost:4000 affiche une page qui les regroupe, utile pour envoyer un seul lien. Elle disparaît hors du mode démonstration : cette adresse ouvre alors l'application client.

## Modifier le code

- API : `cd server`, `npm run dev`. Tests : `npm test`.
- Restaurant et administration : `cd web`, `npm install`, puis `npm run restaurant` ou `npm run admin`. Publier dans le serveur : `npm run build`.
- Applications mobiles : `cd mobile`, `npm install`, puis `npm run client` ou `npm run livreur`. Publier les versions web : `npm run sites`.
- Base PostgreSQL : renseignez `DATABASE_URL`. Sans elle, une base intégrée est créée dans `server/donnees-v3` pour la démonstration, `server/donnees-reelles` sinon.

## Règles à valider par ATAABA Expertise

Elles fonctionnent, mais ce sont des choix provisoires :

- Remplacement d'un plat : le client ne paie jamais plus que le plat commandé. S'il refuse, le plat est retiré et remboursé.
- Preuve par photo : acceptée seulement si la commande est déjà payée. Se désactive dans Administration > Rôles et réglages.
- Une table réservée reste prise deux heures.
- Avance de réservation : versée au restaurant, sans commission, quand le client est venu, absent, ou a annulé trop tard. Remboursée au client dans les autres cas.
- Commission, gains des livreurs, plafond d'espèces et prix des abonnements : chapitre 14 du cahier des charges.

## Ce qui est simulé ou absent

- Paiements Wave, Orange Money et carte : simulés en démonstration, réels hors démonstration avec DEXPAY (voir plus bas).
- Remboursements et versements : calculés et suivis dans Administration > Finances, mais l'argent est envoyé à la main. Abonnements : simulés.
- Codes d'inscription : envoyés par e-mail (Resend) hors démonstration, affichés à l'écran en démonstration. Le numéro de téléphone n'est donc pas vérifié. Notifications sur le téléphone : absentes, les annonces s'affichent dans l'application.
- Carte : OpenStreetMap, avec Internet. Ses serveurs gratuits conviennent à la démonstration, sans garantie de service. Pour l'ouverture au public, prenez un prestataire et renseignez `CARTE_URL` (adresse des images `{z}/{x}/{y}`) et `CARTE_MENTION` (mention légale) dans `server/.env`. Sans Internet, un plan dessiné s'affiche.
- Le guidage pas à pas du livreur s'ouvre dans Google Maps.
- Position et appareil photo dans le navigateur : disponibles sur `localhost` ou en `https`, pas sur une adresse `http://192.168...`.
- Avant une mise en ligne : désactiver le mode démonstration, brancher les prestataires, faire rédiger les textes légaux, faire un audit de sécurité.

## Installer hors démonstration

1. Dans `server/.env`, mettez `MODE_DEMO=false` et renseignez `ORIGINES_WEB`. La base doit être vide : le serveur refuse une base qui contient les comptes de démonstration.
2. Créez le premier administrateur, serveur arrêté : `npm run admin -- "Prénom Nom" "77 123 45 67"`. Le mot de passe s'affiche une seule fois.
3. Lancez `npm start`, puis ouvrez `/admin/`.

### Avec Dokploy

1. Créez un service Compose à partir du dépôt, avec le fichier `docker-compose.prod.yml`.
2. Dans l'onglet Environment, renseignez `DB_PASSWORD` et `ADRESSE` (l'adresse publique, en `https`). Pour une démonstration, ajoutez `MODE_DEMO=true` et `NODE_ENV=demonstration`.
3. Dans l'onglet Domains, reliez l'adresse au service `terangafood-app`, port 4000.
4. Hors démonstration, renseignez aussi `ADMIN_TELEPHONE`, `ADMIN_MOT_DE_PASSE`, `RESEND_API_KEY` et `COURRIEL_EXPEDITEUR`. L'administrateur est créé au premier démarrage.
5. Activez les sauvegardes du volume `donnees`.

Une base de démonstration ne peut pas servir à la vraie plateforme : repartez d'une base vide.

### Paiement en ligne

1. Dans `server/.env`, renseignez les lignes `DEXPAY_...` et `ADRESSE_PUBLIQUE`. Commencez avec les clés de test : rien n'est débité.
2. Relancez le serveur. Il s'arrête avec une explication si un réglage est faux. Des clés réelles demandent `NODE_ENV=production`.
3. Avant l'ouverture, faites un vrai paiement d'un petit montant, puis remboursez-le.

Le client paie d'abord, sur la page de DEXPAY. La commande n'est créée, et visible du restaurant, qu'une fois l'argent reçu. Si elle ne peut plus l'être (créneau dépassé, restaurant suspendu), le montant apparaît dans « À rembourser aux clients ». Sans clés, seules les espèces sont acceptées, et les réservations avec avance sont refusées.

Tout l'argent arrive sur le compte DEXPAY dont les clés sont renseignées. Les versements aux restaurants se font ensuite depuis ce compte.

Les réglages, catégories et questions fréquentes de départ sont créés automatiquement. Les codes d'inscription partent par e-mail : renseignez `RESEND_API_KEY` et `COURRIEL_EXPEDITEUR`. Sans eux, clients, restaurants et livreurs ne peuvent pas s'inscrire.

## Logos des opérateurs de paiement

L'application affiche des pictogrammes neutres. Pour mettre les logos officiels, déposez `wave.png`, `orange-money.png` et `carte.png` dans `server/photos/operateurs`, avec l'accord de chaque opérateur. Le paiement en ligne est dans `server/src/dexpay.ts` (échanges avec DEXPAY) et `server/src/paiements.ts` (suivi).

## Photos

Wikimedia Commons, licences libres, recadrées. Auteurs et licences : `server/photos/credits.json` et page « Crédits photos ». Les licences CC BY-SA demandent de garder ces mentions.
