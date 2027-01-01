# MY COACH — V2

Application web progressive (PWA), mobile-first, en français et thème sombre, conçue pour Jérôme et Sandy.

## Fonctionnalités
- Deux profils distincts et programmes adaptés : musculation Upper/Lower pour Jérôme, marche et natation pour Sandy.
- Journal des séances, charges et répétitions.
- Suivi du poids et des mensurations, avec mini-courbe d’évolution du poids.
- Tableau de bord quotidien : hydratation, pas, objectifs et phrase motivante.
- Journal d’activités et cardio : durée, distance, fréquence cardiaque moyenne et maximale.
- Création de recettes personnelles avec ingrédients et quantités crues.
- Sauvegarde JSON importable/exportable pour transférer les données.
- Journal d'activités : musculation, marche, natation, course, vélo et cardio (durée, distance, FC moyenne/max).
- Courbe de poids à partir des pesées existantes.
- Recettes de base et ajout de recettes personnelles avec ingrédients en poids crus.
- Export/import JSON pour sauvegarder et transférer les données entre téléphones.
- Cache hors ligne de l'interface après le premier chargement.

## Installation iPhone
Ouvrir dans Safari : https://jeromeB66.github.io/fc27-trading-radar/my-coach/ puis Partager > Sur l'écran d'accueil.

## Données, confidentialité et limites
Les données restent dans le stockage local du navigateur. Les deux profils sont séparés dans l'interface, mais il n'y a pas de synchronisation automatique entre iPhone. Pour transférer les données, exporter une sauvegarde sur un appareil puis importer le fichier sur l'autre. Garder une sauvegarde régulière.

Cette PWA ne peut pas lire directement Apple Santé / HealthKit. Les pas, activités et fréquences cardiaques peuvent être saisis manuellement. La connexion automatique à Apple Santé nécessite une application native iOS et des autorisations HealthKit. Les macros, portions et poids cuits affichés sont des estimations.


## V2.1 — Journal nutritionnel
- Journal alimentaire quotidien séparé pour Jérôme et Sandy.
- Saisie par repas : petit-déjeuner, déjeuner, collation et dîner.
- Calcul des calories, protéines, glucides et lipides selon la quantité saisie et les valeurs pour 100 g.
- Distinction explicite entre poids cru, poids cuit et portion/unité.
- Objectifs calories et protéines réglables par profil, avec progression quotidienne et historique par date.
- Les entrées nutritionnelles sont incluses dans la sauvegarde JSON V2.

Le journal calcule les apports à partir des valeurs nutritionnelles saisies : il ne dispose pas encore d'une base alimentaire automatique ni d'une lecture Apple Santé. Les données restent locales à chaque téléphone jusqu'à la mise en place d'une synchronisation sécurisée.

## V2.2 — Espace couple
- Tableau de bord commun avec une carte par profil : poids le plus récent, évolution depuis le premier relevé, activités des 7 derniers jours, pas, hydratation, calories et protéines du jour.
- Contrôle de partage local indépendant pour chaque profil : masquer ou afficher ses indicateurs dans l'espace couple.
- Les indicateurs sont calculés depuis les journaux existants et ne dupliquent pas les données.
- Cette vue commune fonctionne sur les données présentes sur un même appareil. Elle ne synchronise pas encore deux iPhone à distance ; aucune donnée personnelle n'est envoyée vers un serveur par cette fonctionnalité.


## V2.3 — Synchronisation chiffrée (préparation)
- Interface de configuration du serveur cloud indépendant, de l'identifiant de famille et du jeton d'accès.
- Chiffrement AES-GCM côté navigateur avec clé dérivée par PBKDF2 ; la phrase de chiffrement n'est pas conservée dans le stockage local.
- Fusion des journaux des deux profils avant envoi et contrôle de révision pour détecter les modifications concurrentes.
- Synchronisation volontaire par bouton ; pas encore automatique en arrière-plan.
- Le Worker Cloudflare et le schéma D1 sont fournis dans `my-coach-sync/`. Le service doit être déployé et configuré par le propriétaire du compte Cloudflare avant utilisation.

La synchronisation cloud ne transporte pas les données Apple Santé de l'application iOS native. Elle concerne les données PWA stockées localement. Le service n'a pas encore fait l'objet d'un audit de sécurité et ne doit pas être présenté comme un service médical.
