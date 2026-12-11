# 2026-12-11 — Carte d'annonce des déploiements plus lisible

## Contexte

La première version de la carte Discord (cf.
[annonce des déploiements](./2026-12-11-annonce-deploiements-discord.md))
empilait une dizaine de champs titrés, avec des rubriques en gras et un lien
par PR : Maxime la trouvait difficile à lire.

## Changements

`.github/scripts/deploy-notification.mjs` :

- la carte s'ouvre sur une **grille** de trois cases : Avant, Après, Nature
  (En ligne, Demandée, Résultat en cas d'échec). Discord n'affiche pas les
  tableaux Markdown ; les cases `inline` se rangent par trois. La description
  s'affichant toujours avant les cases, tout passe en cases ;
- **Au programme** : une ligne par PR précédée de l'emoji de sa rubrique
  (`✨ Exporter…`, `🐛 Corriger…`), sans auteur ni numéro, douze au plus et
  dans la limite de 1024 caractères d'une case ;
- **Liens** sur une seule ligne (📝 notes, 🔀 comparer, 🌐 site, ⚙️ run) ;
- en bas, une seconde grille : Par (auteur et déclencheur), Durée, Images ;
- le titre renvoie aux notes de version (au run en cas d'échec) ;
- titres raccourcis (« 🚀 AgoraPilot 1.9.2 est en ligne », « ❌ Le
  déploiement de la 1.9.2 a échoué ») ;
- étapes en échec ou à vérifier dans une case dédiée.

`docs/deploiement-prod.md` : description de la carte mise à jour.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 42 tests verts ; ordre et
  contenu des cases vérifiés pour une réussite et un échec de build, limites
  de Discord (25 cases, 1024 caractères par case) comprises.
- Cartes d'essai envoyées dans `#deploiements` à chaque étape (réussite de la
  v1.0.1 avec ses vraies notes, échec de build).

## Commit

_voir PR_
