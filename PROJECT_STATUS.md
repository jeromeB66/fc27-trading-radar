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

- Worker source sur GitHub : **2.6.0**, commit consolidé : `82c24a4f6f352312ad6063f79a38b5fc9a2840b1`.
- Dernière version précédemment vérifiée sur le Worker de test en ligne : **2.5.0**. La 2.6.0 est enregistrée sur GitHub mais son déploiement Cloudflare n'a pas été confirmé.
- Dernières corrections frontend sur `main` :
  - `7f647d5f0ba12ae4ec4a8dc313186fe43d574055` — correction d'un identifiant HTML dupliqué entre le compteur « Échangeables » et le menu de statut de Mon Club.
  - `56b8a882277fb32e61ca67381c03ec1c1bdb16f8` — les changements de filtres radar ne relancent plus les appels coûteux d'analytics et de diagnostic ; ces données ne sont rechargées qu'à l'ouverture ou lors d'un rafraîchissement manuel.
  - `bed868c3c6b9f3cb7fe1e7f62d09463e340d6f59` — le radar distingue relevés bruts et observations propres, affiche les risques, et nomme précisément la source du dernier prix.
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
- Test d'intégration simulé du radar : les cinq stratégies qualifient les catégories attendues ; une carte qualifiée avec 8 observations propres peut maintenant déclencher un signal si son seuil d'achat est atteint ; les prix périmés et les anomalies restent bloquants.
- Historique : les observations espacées de moins de 3 heures sont regroupées pour éviter qu'une série de collectes rapprochées ne gonfle artificiellement les seuils ; 12 relevés horaires simulés ne donnent que 4 observations distinctes.
- Diagnostics : le compteur porte maintenant sur les 8 derniers jours, comme le radar, et indique explicitement qu'il s'agit de relevés bruts avant nettoyage.
- Recherche/fiche carte : le dernier prix affiché est désormais limité à la source FUT.GG PS5 Dynamic, afin d'éviter de mélanger d'anciennes sources de prix.
- Ces tests sont des tests de code/simulation, pas une preuve de performance ou de disponibilité du Worker Cloudflare en production.

## Prochaines étapes — à faire en lot, pas en micro-déploiements

1. Déployer une seule fois le Worker candidat 2.6.0 sur le Worker de test Cloudflare.
2. Vérifier les réponses réelles des cinq stratégies et le diagnostic des 8 derniers jours.
3. Vérifier l'affichage de Trading Pro sur iPhone et la correction Mon Club.
4. Si les données réelles sont cohérentes, figer cette livraison ; sinon, regrouper les derniers ajustements avant une seule nouvelle validation.
5. L'assistant ne dispose pas d'un accès de déploiement Cloudflare ; le déploiement de test reste l'unique action manuelle nécessaire.

## Règles de travail

- L'utilisateur ne code pas et ne veut pas être transformé en testeur de chaque petite correction.
- Prendre en charge l'audit, les modifications GitHub et les tests automatisables.
- Ne pas multiplier les versions pour des détails isolés ; consolider les corrections.
- Ne jamais toucher aux Workers de production.
- Ne jamais inventer des opportunités ou prétendre qu'un prix FUT.GG est une annonce PS5 en direct.
- Ne demander à l'utilisateur une action Cloudflare que lorsque le lot est prêt à être validé.
