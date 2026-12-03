# 2026-12-03 — Politique de confidentialité pour l'app Meta

## Contexte

Pour passer l'app Meta de production (« LA BUISSE - prod ») en mode Live, et
rendre ses publications visibles du public, la page « Publier » de la console
Meta exige une **URL de politique de confidentialité**. C'était la seule
condition manquante (0 action requise, cas d'utilisation en place).

L'app ne fait que publier sur la Page « Ville de La Buisse » : elle ne collecte
aucune donnée des utilisateurs de Facebook. La politique le dit, simplement.

## Changements

- `apps/front/public/confidentialite.html` : page statique en français, servie
  sans connexion à `/confidentialite.html`. Ce que fait l'app (publier), aucune
  donnée des utilisateurs de Facebook collectée, données conservées (jeton,
  nom et identifiant de la Page, autorisations, date du dernier contrôle),
  retrait de l'accès et suppression (`#suppression`), contact
  `lpzkjdoi@icloud.com`, choisi par Maxime. Pas de CSS : la CSP (`style-src
  'self'`) refuse les styles en ligne, et une feuille non hachée serait mise en
  cache un an par nginx.
- `docker-ci.yml` : le front de prod doit servir cette page telle quelle, et
  non la SPA à sa place.
- `docs/configuration-meta.md` : URL de la politique et des instructions de
  suppression ; `README.md` : point « Mentions légales / RGPD » complété.

## Vérification

- `npm run build -- --configuration production` : la page est copiée dans
  `dist/front/browser/confidentialite.html`.
- Docker CI (PR) : la page est servie par l'image de prod.
- Après publication de la version : URL renseignée dans la console Meta, puis
  passage en Live.

## Commit

Voir la PR `claude/page-confidentialite`.
