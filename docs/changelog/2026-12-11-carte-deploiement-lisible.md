# 2026-12-11 — Carte d'annonce des déploiements plus lisible

## Contexte

La première version de la carte Discord (cf.
[annonce des déploiements](./2026-12-11-annonce-deploiements-discord.md))
empilait une dizaine de champs titrés, avec des rubriques en gras et un lien
par PR : Maxime la trouvait difficile à lire.

## Changements

`.github/scripts/deploy-notification.mjs` :

- tout l'essentiel passe dans la description, lue de haut en bas : passage de
  version en gras, puis une ligne par PR précédée de l'emoji de sa rubrique
  (`✨ Exporter…`, `🐛 Corriger…`), sans auteur ni numéro, douze au plus, puis
  les liens sur une seule ligne (📝 notes, 🔀 comparer, 🌐 site, ⚙️ run) ;
- les détails du run tiennent sur une ligne de trois champs courts en bas :
  Par (auteur et déclencheur), Durée, Images ;
- le titre renvoie aux notes de version (au run en cas d'échec) ;
- titres raccourcis (« 🚀 AgoraPilot 1.9.2 est en ligne », « ❌ Le
  déploiement de la 1.9.2 a échoué ») ;
- étapes en échec ou à vérifier listées dans la description, sous un intertitre.

`docs/deploiement-prod.md` : description de la carte mise à jour.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 40 tests verts ; la description
  complète d'une réussite et d'un échec de build est vérifiée mot pour mot.
- Deux cartes d'essai envoyées dans `#deploiements` (réussite de la v1.0.1
  avec ses vraies notes, échec de build).

## Commit

_voir PR_
