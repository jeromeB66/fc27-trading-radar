# MY COACH — application iOS native

Le projet iOS natif est développé séparément de la PWA existante dans `my-coach/`, qui reste préservée.

## Fonctions actuellement codées
- Interface sombre SwiftUI avec onglets Accueil, Suivi, Cardio, Sport, Recettes et Profil.
- Sélecteur d'espaces Jérôme / Sandy et objectifs distincts.
- Phrase de motivation quotidienne.
- Lecture HealthKit : pas du jour, calories actives, dernière fréquence cardiaque, fréquence au repos, historique de fréquence au repos sur 30 jours et entraînements récents.
- Hydratation quotidienne avec ajouts rapides et progression vers un objectif.
- Pesées et mensurations : taille, hanches, poitrine, bras et cuisse.
- Historique et courbe du poids.
- Programme Upper A / Lower A / Upper B / Lower B.
- Carnet de musculation : exercice, séries, répétitions et charges.
- Objectifs de marche et de natation pour Sandy.
- Historique manuel des séances.
- Recettes de départ et création de recettes personnalisées.
- Sauvegarde locale structurée via Codable / UserDefaults.

## Apple Santé / Zepp
L'application demande uniquement un accès en lecture aux pas, à la fréquence cardiaque, à la fréquence cardiaque au repos, aux calories actives, à la distance marche/course et aux entraînements. Les données visibles dépendent de ce que Zepp écrit effectivement dans Apple Santé et des autorisations accordées sur l'iPhone.
Les séries, répétitions et charges de musculation ne sont pas garanties dans les données HealthKit : elles peuvent être saisies dans le carnet MY COACH.

## Limites importantes
- Le stockage est actuellement local à chaque installation. Les deux iPhone ne partagent pas encore les données.
- L'authentification, les invitations de couple et la synchronisation cloud sécurisée restent à construire.
- Les zones cardio, les tendances de fréquence cardiaque pendant l'effort, la récupération, les graphiques de mensurations et les objectifs nutritionnels détaillés restent à développer.
- Le code doit encore réussir la compilation iOS Simulator et être testé sur un iPhone physique. Un workflow GitHub Actions macOS a été ajouté pour lancer cette vérification.
- Le projet n'est pas encore signé, distribué par TestFlight, ni installable directement depuis ce dépôt.
- L'installation sur iPhone nécessite une compilation iOS signée via Xcode ou une chaîne Apple appropriée. HealthKit doit être autorisé pour l'identifiant d'application dans les réglages de signature Apple.

## Build
Le workflow `.github/workflows/my-coach-ios.yml` compile la cible MYCoach sur un runner macOS pour iOS Simulator. Une compilation réussie ne valide pas à elle seule les permissions Santé ni les échanges de données avec la Bip Max.

## Ouvrir le projet
Ouvrir `MYCoach.xcodeproj` dans Xcode sur un Mac, sélectionner la cible MYCoach, vérifier la capacité HealthKit, configurer la signature Apple puis lancer sur un iPhone.


## HealthKit — cardio enrichi
- Distance marche/course cumulée du jour.
- Fréquence cardiaque moyenne et maximale calculée à partir des échantillons Santé pendant chaque entraînement importé (30 derniers jours), lorsque des échantillons sont disponibles.
- Ces valeurs dépendent de la qualité et de la granularité des données écrites dans Apple Santé par la montre et Zepp ; elles ne sont pas garanties pour toutes les séances.
