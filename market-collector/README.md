# FC27 Market Collector

Extension Chrome Manifest V3 en lecture seule. Elle capture les annonces Buy Now visibles sur le marché EA FC 27, puis peut les analyser avec les références PS5 du Worker de test.

## Installation de test

1. Télécharger le dossier `market-collector` depuis le dépôt GitHub.
2. Dans Chrome sur ordinateur, ouvrir `chrome://extensions`.
3. Activer le mode développeur.
4. Choisir **Charger l'extension non empaquetée** et sélectionner le dossier `market-collector`.
5. Ouvrir l'application Web EA FC 27 et effectuer une recherche manuelle sur le marché.
6. Cliquer sur l'icône FC27 Market Collector puis sur **Capturer les annonces affichées**.
7. Répéter plusieurs fois au même plafond Max Buy. Pour une première analyse, viser au moins cinq recherches distinctes et rapprochées.
8. Cliquer sur **Analyser les captures**. L'extension récupère les prix de référence via le Worker de test, puis affiche les décisions et plafonds calculés.
9. L'export JSON reste disponible pour conserver les observations.

## Logique d'analyse

- Taxe EA intégrée : 5 %.
- Bénéfice net calculé à partir du prix de référence PS5 moins le Buy Now observé.
- Un candidat d'achat exige au minimum cinq recherches récentes au même plafond, au moins trois observations rentables et au moins 60 % d'observations au-dessus du bénéfice minimal.
- Les captures de plus de cinq minutes ne peuvent pas produire de candidat d'achat.
- Une capture est refusée si le plafond Max Buy ou les identifiants nom + note sont absents.
- Les diagnostics indiquent le nombre de lignes visibles, d'annonces avec Buy Now, de noms et de notes détectés.
- Les captures strictement identiques au même plafond sont dédupliquées : reprendre cinq fois la même page ne suffit pas à valider cinq recherches.
- Une correspondance de carte non unique dans le catalogue est considérée ambiguë et ne reçoit aucun prix de référence.
- Les prix FUT.GG PS5 sont des références, pas des annonces live. Même un candidat doit être vérifié dans EA avant achat.

## Données capturées

- Heure de capture et URL de la page.
- Nom de carte et note, si visibles.
- Prix Buy Now.
- Temps restant, si lisible.
- Plafond Max Buy, si détecté.

Le format est versionné : `fc27-market-captures-v1`. Les observations et le cache de références restent dans le stockage local Chrome jusqu'à l'effacement.

## Limites et sécurité

- Aucun identifiant, cookie, jeton ou mot de passe EA n'est lu ou transmis.
- La seule requête réseau de l'analyse est une lecture du catalogue de prix du Worker de test ; aucune donnée de compte ou de capture n'y est envoyée.
- Aucun clic de recherche, enchère, achat ou confirmation n'est automatisé.
- Elle ne lit que les annonces présentes dans le DOM au moment de la capture (page affichée, généralement jusqu'à environ 21 résultats).
- Une annonce capturée peut disparaître immédiatement après la capture. Il faut vérifier sa présence en jeu avant achat.
- L'extension doit être installée sur Chrome ordinateur ; elle ne s'exécute pas dans l'application iOS ChatGPT.
