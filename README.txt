# FC27 Trading Radar — version 1.0

## Contenu
- `index.html` : application web responsive.
- `manifest.webmanifest` : configuration installable PWA.
- `sw.js` : cache hors connexion.
- `icon.svg` : icône.

## Démarrage local
Décompresser le dossier puis ouvrir `index.html` dans un navigateur. Les fonctions de base (saisie, calculs, import/export CSV) fonctionnent localement.

## Installation comme application iPhone
Une PWA doit être publiée sur une adresse HTTPS pour être installable :
1. Héberger gratuitement ce dossier sur un hébergeur statique HTTPS (par exemple GitHub Pages ou Cloudflare Pages).
2. Ouvrir l'adresse dans Safari sur iPhone.
3. Partager > Sur l'écran d'accueil.

## Limites actuelles
- Aucun prix du marché n'est récupéré automatiquement.
- Les observations et paramètres sont enregistrés dans le stockage local du navigateur ; ils ne sont pas synchronisés entre iPhone et PC.
- Les signaux sont des estimations simplifiées. Le prix observé est utilisé comme prix de revente cible, et le calcul retire 5 % de taxe. Il faut confirmer le prix réel et la liquidité avant tout achat.
- Une source de données ne sera connectée qu'après vérification de son accès, de ses conditions et de sa compatibilité PS5.

## Format CSV
`name,version,category,platform,price,price_6h,price_24h,price_7d,source,updated_at,sales_volume`
