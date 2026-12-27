# FC27 Market Collector

Extension Chrome Manifest V3 en lecture seule. Elle capture uniquement les annonces Buy Now déjà visibles dans les résultats du marché EA FC 27.

## Installation de test

1. Télécharger le dossier `market-collector` depuis le dépôt GitHub.
2. Dans Chrome sur ordinateur, ouvrir `chrome://extensions`.
3. Activer le mode développeur.
4. Choisir **Charger l'extension non empaquetée** et sélectionner le dossier `market-collector`.
5. Ouvrir l'application Web EA FC 27 et effectuer une recherche manuelle sur le marché.
6. Cliquer sur l'icône FC27 Market Collector puis sur **Capturer les annonces affichées**.
7. Répéter après chaque recherche / plafond d'achat.
8. Cliquer sur **Exporter les captures JSON** pour récupérer les observations.

## Données capturées

- Heure de capture et URL de la page.
- Nom de carte et note, si visibles.
- Prix Buy Now.
- Temps restant, si lisible.

Le format est versionné : `fc27-market-captures-v1`. Les données restent dans le stockage local Chrome jusqu'à l'export ou l'effacement.

## Limites et sécurité

- Aucun identifiant, cookie, jeton ou mot de passe n'est lu ou transmis.
- Aucune requête réseau n'est effectuée par l'extension.
- Aucun clic de recherche, enchère, achat ou confirmation n'est automatisé.
- Elle ne lit que les annonces présentes dans le DOM au moment de la capture (page affichée, généralement jusqu'à environ 21 résultats).
- Une annonce capturée peut disparaître immédiatement après la capture. Il faudra donc vérifier sa présence en jeu avant achat.
- L'extension doit être installée sur Chrome ordinateur ; elle ne s'exécute pas dans l'application iOS ChatGPT.
