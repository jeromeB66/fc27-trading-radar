# MY COACH — application iOS native

Le projet iOS natif est développé séparément de la PWA existante dans `my-coach/`, qui reste préservée.

## Fonctions présentes dans cette première base native
- Navigation dédiée : Accueil, Suivi, Sport, Recettes et Profil.
- Espaces Jérôme et Sandy avec objectifs différents.
- Tableau de bord sombre avec phrase de motivation quotidienne.
- Lecture HealthKit : pas du jour, dernière fréquence cardiaque, fréquence au repos et entraînements des 30 derniers jours.
- Saisie de l'hydratation, pesées et tour de taille.
- Courbe d'évolution du poids dès qu'au moins deux pesées existent.
- Historique local des séances sportives.
- Programme Upper/Lower de Jérôme et objectifs marche/natation de Sandy.
- Recettes de départ et ajout de recettes personnalisées.
- Stockage local sur l'iPhone via UserDefaults avec encodage Codable.

## Apple Santé / Zepp
L'application demande uniquement un accès en lecture aux pas, à la fréquence cardiaque, à la fréquence cardiaque au repos, aux calories actives, à la distance marche/course et aux entraînements. Les données visibles dépendent de ce que Zepp écrit effectivement dans Apple Santé et des autorisations accordées sur l'iPhone.
Les séries, répétitions et charges de musculation ne sont pas garanties dans les données HealthKit.

## Limites actuelles — à ne pas confondre avec une version publiée
- Le stockage est local à chaque appareil. Les deux iPhone ne partagent pas encore leurs données.
- L'authentification, la synchronisation cloud sécurisée et les invitations de couple restent à construire.
- Les mensurations complémentaires, les graphiques avancés, les zones cardio, les calories détaillées et le carnet d'exercices avec séries/répétitions/charges restent à développer.
- Le projet n'a pas encore été compilé et validé sur un iPhone physique ni distribué via TestFlight.
- L'installation sur iPhone nécessite une compilation iOS signée via Xcode ou une chaîne de build Apple appropriée. Le droit HealthKit doit être activé pour l'identifiant d'application dans les réglages de signature Apple.

## Vérification automatique
Le workflow GitHub Actions `.github/workflows/my-coach-ios.yml` tente une compilation iOS Simulator sur un runner macOS à chaque modification du dossier natif. Cela valide la compilation, pas les autorisations Santé ni le fonctionnement sur une vraie montre.

## Ouvrir le projet
Ouvrir `MYCoach.xcodeproj` dans Xcode sur un Mac, sélectionner la cible MYCoach, vérifier la capacité HealthKit, configurer la signature Apple puis lancer sur un iPhone.
