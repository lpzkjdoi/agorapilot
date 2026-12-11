# 2026-12-11 — Carte d'annonce des déploiements plus lisible

## Contexte

La première carte Discord (cf. [annonce des
déploiements](./2026-12-11-annonce-deploiements-discord.md)) empilait ses
parties sans respiration, avec une liste des PR et des détails du run que
Maxime ne jugeait pas utiles : elle était difficile à lire. Deux autres mises
en page ont été essayées dans `#deploiements` (texte suivi, grille de cases
Avant / Après / Nature) puis écartées ; Maxime a retenu la première carte,
allégée et aérée.

## Changements

`.github/scripts/deploy-notification.mjs` :

- retirés : « 📦 Au programme » (résumé des PR, et la fonction
  `summarizeReleaseNotes`), « ⚙️ Déclenché par » et « 🐳 Images » ;
- une ligne vide entre chaque partie : description, Changelog, À regarder ou
  Étapes en échec, Durée, Liens. Discord retirant les lignes vides en fin de
  bloc, chaque partie sauf la dernière se termine par un caractère invisible
  (`SPACER`) ;
- toutes les parties sur toute la largeur (plus de champs côte à côte).

`deploy-prod.yml` : le job `notify` ne transmet plus que l'URL de la Release
(plus ses notes) ni l'indicateur d'images reconstruites.

`docs/deploiement-prod.md` : description de la carte mise à jour.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 37 tests verts, dont l'ordre
  des parties et la ligne vide entre chacune.
- Cartes d'essai envoyées dans `#deploiements` (réussite de la v1.0.1, échec
  de build) : format validé par Maxime.

## Commit

_voir PR_
