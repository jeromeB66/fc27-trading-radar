# MY COACH — synchronisation chiffrée

Ce backend indépendant synchronise les données des deux profils. Le navigateur chiffre la sauvegarde avec AES-256-GCM avant l'envoi ; le Worker ne reçoit jamais la phrase de chiffrement.

## Déploiement Cloudflare (gratuit dans les limites du forfait)

Le dossier doit être déployé comme Worker indépendant. Depuis un ordinateur avec Node.js et Wrangler :

1. Ouvrir un terminal dans le dossier my-coach-sync.
2. Se connecter : npx wrangler login
3. Créer la base : npx wrangler d1 create my-coach-sync
4. Copier le database_id retourné dans wrangler.toml à la place de REMPLACER_PAR_ID_D1.
5. Créer la table : npx wrangler d1 execute my-coach-sync --remote --file=./migrations/0001_init.sql
6. Définir le secret : npx wrangler secret put SYNC_TOKEN (utiliser un jeton aléatoire long, au moins 32 caractères).
7. Déployer : npx wrangler deploy

Après déploiement, vérifier l'adresse /health. Le Worker répond sur /sync/{identifiantFamille}.

## Configuration des deux iPhone

Dans l'onglet Sync de MY COACH, sur chacun des deux iPhone, saisir exactement :
- la même URL du Worker (https://...workers.dev) ;
- le même identifiant de famille (6 à 64 caractères : lettres, chiffres, tiret ou underscore) ;
- le même jeton SYNC_TOKEN ;
- la même phrase de chiffrement (12 caractères minimum, idéalement une longue phrase unique).

Enregistrer la configuration, puis utiliser « Tester la connexion ». Pour envoyer ou récupérer les données, appuyer sur « Synchroniser maintenant » sur chaque téléphone. La synchronisation est manuelle pour le moment.

## Protections

- HTTPS et authentification Bearer.
- Chiffrement AES-256-GCM côté navigateur, clé dérivée par PBKDF2-SHA-256 (310 000 itérations).
- Le serveur stocke uniquement le texte chiffré.
- La base D1 utilise une mise à jour SQL conditionnelle atomique et une révision pour éviter les écrasements concurrents.
- Les requêtes sont limitées à 1,5 Mo ; les accès CORS sont limités à l'origine GitHub Pages de MY COACH.
- Le jeton est conservé localement sur chaque iPhone ; la phrase de chiffrement n'est pas enregistrée.

Conservez le jeton et la phrase de chiffrement en lieu sûr. Sans la phrase, une sauvegarde cloud ne pourra pas être déchiffrée.

## Limites actuelles

Le code du serveur est prêt dans ce dépôt, mais il n'est pas encore déployé dans votre compte Cloudflare : la base D1 et le secret doivent être créés dans votre compte. Tant que ce déploiement n'est pas fait, la synchronisation entre iPhone ne fonctionnera pas.

La PWA ne peut pas lire Apple Santé. L'import HealthKit est réservé au projet iOS natif ; il doit être compilé, signé et testé sur un iPhone. Les données de la Bip Max ne seront disponibles que si Zepp les écrit dans Apple Santé et si les autorisations sont accordées.
