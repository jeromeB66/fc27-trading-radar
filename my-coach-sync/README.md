# MY COACH — synchronisation chiffrée

Backend indépendant de l'API FC27. Il stocke uniquement une enveloppe chiffrée côté navigateur ; le Worker ne possède pas la phrase de chiffrement et ne peut pas lire les données personnelles.

## Architecture
- Cloudflare Worker + D1 (offre gratuite possible selon les quotas du compte).
- Authentification par secret Worker `SYNC_TOKEN`.
- Chiffrement AES-GCM côté iPhone avec une clé dérivée par PBKDF2.
- Révision optimiste pour éviter d'écraser silencieusement une synchronisation concurrente.
- Un identifiant de famille commun aux deux téléphones.

## Déploiement — à faire dans le compte Cloudflare
1. Créer une base D1 nommée `my-coach-sync`.
2. Exécuter le SQL de `migrations/0001_init.sql`.
3. Remplacer `REPLACE_WITH_YOUR_D1_DATABASE_ID` dans `wrangler.toml` par l'identifiant de la base.
4. Déployer ce Worker indépendant avec `npx wrangler deploy`.
5. Ajouter le secret `SYNC_TOKEN` au Worker (secret aléatoire long, jamais dans GitHub).
6. Vérifier `https://<worker-url>/health`.

## Configuration sur les iPhone
Les deux appareils utiliseront la même URL Worker, le même identifiant de famille, le même jeton d'accès et la même phrase de chiffrement. Choisir une phrase longue et unique. Ne pas utiliser un mot de passe déjà employé ailleurs.

## Sécurité et limites
- Le contenu envoyé à D1 est chiffré sur l'appareil en AES-GCM ; le serveur ne reçoit pas la phrase de chiffrement.
- Le jeton d'accès autorise l'accès à l'API ; toute personne qui le possède peut remplacer ou télécharger l'enveloppe chiffrée, mais ne peut pas la déchiffrer sans la phrase.
- Perdre la phrase de chiffrement rend les sauvegardes cloud illisibles.
- Les données restent locales tant que le Worker n'est pas déployé et configuré dans MY COACH. Le Worker expose /health et /sync/{familyId}, limite les sauvegardes à 1,5 Mo et utilise une mise à jour SQL conditionnelle atomique pour gérer les conflits.
- Ce service n'est pas encore certifié ni audité pour des données médicales ; il s'agit d'un stockage de suivi sportif personnel.
