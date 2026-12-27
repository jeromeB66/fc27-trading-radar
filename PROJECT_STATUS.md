# FC27 Trading Pro — état de référence du projet

Dernière mise à jour : 2026-12-27

Ce fichier est la source de vérité pour reprendre le projet sans recommencer les décisions à chaque conversation.

## Objectif produit

Construire une application mobile-first d'achat-revente FC27 Ultimate Team sur PS5, utilisable sans compétence technique :
- radar multi-stratégies : Easy Lazy, Millionnaire, Avion, Icônes, Spéciales ;
- prix de référence FUT.GG PS5 Dynamic, historique, détection d'anomalies ;
- prix d'achat maximum et bénéfice net après taxe EA de 5 % ;
- filtres, watchlist, signaux à vérifier en jeu ;
- journal, export CSV et sauvegarde/restauration JSON ;
- Mon Club, liaison manuelle au catalogue et actualisation des prix ;
- interface iPhone et page d'accueil orientée Trading Pro.

## Dépôts et environnements

- Dépôt : `jeromeB66/fc27-trading-radar`, branche `main`.
- Frontend : `trading-pro.html`.
- Page d'accueil : `index.html` redirige vers `trading-pro.html`.
- Manifest PWA : `manifest.webmanifest`, nom FC27 Trading Pro.
- Worker source : `worker-v2.4.1.js`.
- Configuration : `wrangler.toml`.
- Worker de test : `https://fc27-market-radar-test.jeromeblay.workers.dev`.
- URL frontend prévue : `https://jeromeB66.github.io/fc27-trading-radar/trading-pro.html`.
- D1 de test : `fc27-market-radar-v2-db`.
- Les Workers de production `fc27-market-radar-v2` et `fc27-trading-api` ne doivent jamais être modifiés dans ce projet.

## État du code au 27 décembre 2026

- Worker source sur GitHub : **2.5.1**, commit de correction le plus récent du moteur : `d52671bc16c789ab0a8bcd4677e2c29a804f30bd`.
- Version précédemment vérifiée sur le Worker de test en ligne : **2.5.0**. La 2.5.1 est enregistrée dans GitHub mais son déploiement Cloudflare n'a pas été confirmé.
- Dernières corrections frontend sur `main` :
  - `7f647d5f0ba12ae4ec4a8dc313186fe43d574055` — correction d'un identifiant HTML dupliqué entre le compteur « Échangeables » et le menu de statut de Mon Club.
  - `56b8a882277fb32e61ca67381c03ec1c1bdb16f8` — les changements de filtres radar ne relancent plus les appels coûteux d'analytics et de diagnostic ; ces données ne sont rechargées qu'à l'ouverture ou lors d'un rafraîchissement manuel.
- Vérifier la publication GitHub Pages avant de supposer que ces corrections sont visibles sur le téléphone.

## Données et collecte

- Source des prix : FUT.GG PS5 Dynamic via Crawlora.
- Secret Crawlora : `CRAWLORA_API_KEY` configuré comme secret Cloudflare du Worker de test. Ne jamais copier le secret dans le dépôt, le frontend ou une conversation.
- Les prix sont des références publiées par FUT.GG, **pas des annonces en direct du marché PS5**.
- Aucune carte ne doit être présentée comme achetable automatiquement : l'utilisateur vérifie toujours le prix et la disponibilité dans le jeu.
- Collecte planifiée toutes les heures, rotation de 20 pages sur 100 ; chaque lot revient environ toutes les 5 heures.
- Dernier diagnostic fourni le 27/12 au matin : 9 616 cartes avec prix, 34 895 snapshots, moyenne 3,63 observations ; 36 cartes dans la tranche 8–11, aucune à 12+.
- Ces chiffres évoluent avec la collecte et doivent être actualisés avant toute conclusion sur la disponibilité des stratégies.

## Seuils des stratégies

| Stratégie | Historique propre minimum | Contraintes |
|---|---:|---|
| Avion | 8 | volatilité max. 15 |
| Cartes spéciales | 8 | uniquement les cartes identifiées comme spéciales |
| Millionnaire | 12 | volatilité max. 8 |
| Icônes | 12 | uniquement les cartes Icon |
| Easy Lazy | 24 | volatilité max. 4,5 |

Les seuils sont calculés sur les observations conservées après nettoyage des anomalies, pas sur le nombre brut.

## Calculs et prudence

- Taxe EA : 5 %.
- Le calculateur utilise le produit net après taxe, puis applique la marge et le bénéfice minimum demandé.
- Les paliers de prix du marché doivent être vérifiés en jeu.
- Un historique insuffisant reste une surveillance, jamais un signal d'achat.
- Une donnée trop ancienne, une anomalie ou une forte chute doit empêcher la promotion en opportunité.
- `buyableNow` et `verifiedInGame` restent faux tant qu'aucune vérification du marché PS5 en jeu n'a été faite.

## Fonctionnalités frontend

- Radar avec sélection multiple des cinq tactiques, filtre signal, recherche, budget et bénéfice minimum.
- Journal des achats/reventes, calcul de résultat net, ROI, bilan par tactique, export CSV, sauvegarde/restauration JSON.
- Mon Club avec ajout/import/export JSON, liaison manuelle au catalogue, actualisation par lots et analyse radar.
- Journal et Mon Club sont stockés localement dans le navigateur (`localStorage`) : ils ne sont pas synchronisés entre appareils. Faire des sauvegardes JSON.
- L'accès public FUT.GG du club peut être ouvert depuis Mon Club, mais il n'y a pas de synchronisation EA/FUT.GG automatique autorisée. Ne pas scraper le profil ni demander de mot de passe EA ou code OTP.

## Vérifications techniques réalisées le 27/12

- Syntaxe JavaScript du Worker 2.5.1 : OK.
- Syntaxe JavaScript du frontend : OK.
- Identifiants DOM référencés par le frontend : aucun manquant.
- Identifiants HTML dupliqués : aucun après le correctif `clubTradeableCount`.
- Contrôle des références DOM du frontend : aucun identifiant manquant.
- Réduction des lectures D1 côté interface : changement de tactique / bénéfice minimum = un appel radar, sans recharger analytics et diagnostics.
- Tests unitaires locaux du moteur :
  - seuil Avion 8 : OK ;
  - seuil Millionnaire 12 : OK ;
  - seuil Easy Lazy 24 : OK ;
  - filtre Icônes réservé aux cartes Icon : OK ;
  - filtre Spéciales réservé aux cartes spéciales : OK ;
  - calcul exemple vente 100 000, taxe 5 000, net 95 000, marge 5 %, achat max 90 476, bénéfice net 4 524 : OK.
- Test d'intégration simulé du radar : les cinq stratégies qualifient les catégories attendues ; une carte qualifiée avec 8 observations propres n'est plus bloquée à tort par le seuil générique de 24 ; les risques de fraîcheur restent bloquants.
- Ces tests sont des tests de code/simulation, pas une preuve de performance ou de disponibilité du Worker Cloudflare en production.

## Prochaines étapes — à faire en lot, pas en micro-déploiements

1. Finaliser l'audit des cinq stratégies et des risques, y compris les historiques aberrants et données périmées.
2. Contrôler les performances D1 avec le volume réel et éviter les lectures répétitives coûteuses.
3. Vérifier le comportement complet du frontend contre le Worker de test.
4. Regrouper toute correction restante en une seule livraison candidate.
5. Demander un seul déploiement Cloudflare du Worker de test lorsque les tests sont terminés ; l'assistant ne dispose pas d'un accès de déploiement Cloudflare.
6. Valider les réponses réelles des cinq stratégies et l'affichage sur iPhone avant de parler de version stable.

## Règles de travail

- L'utilisateur ne code pas et ne veut pas être transformé en testeur de chaque petite correction.
- Prendre en charge l'audit, les modifications GitHub et les tests automatisables.
- Ne pas multiplier les versions pour des détails isolés ; consolider les corrections.
- Ne jamais toucher aux Workers de production.
- Ne jamais inventer des opportunités ou prétendre qu'un prix FUT.GG est une annonce PS5 en direct.
- Ne demander à l'utilisateur une action Cloudflare que lorsque le lot est prêt à être validé.
