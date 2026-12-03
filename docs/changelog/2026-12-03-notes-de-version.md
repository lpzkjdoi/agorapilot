# 2026-12-03 — Notes de version générées par GitHub, rubriques à emojis

## Contexte

Avant la première mise en production (v1.0.0), aucune note de version
n'existait : `docs/changelog/` tient un compte-rendu technique par tâche, mais
rien ne disait ce qu'apporte une version, et aucune GitHub Release n'était
créée. Un `CHANGELOG.md` rédigé à la main a été envisagé puis écarté par
Maxime : la génération doit être **automatique côté GitHub**, avec des emojis
pour la lisibilité.

## Changements

- **`.github/release.yml`** : rubriques des notes générées, d'après les labels
  des PR : ✨ Nouveautés, 💄 Améliorations, 🐛 Corrections, 🔒 Sécurité,
  📝 Documentation, 🔧 Technique, 📦 Dépendances, 🗂️ Autres changements ; les PR
  `hors-notes` sont exclues.
- **`.github/scripts/pr-labels.mjs`** (+ `pr-labels.test.mjs`, 16 tests
  `node:test`) : décide des labels d'une PR. Type d'après le premier mot du
  titre (infinitif ou conjugué, préfixes conventional commits), ou d'après les
  fichiers pour une PR de documentation ou d'outillage seuls ; zones `front`,
  `back`, `infra` ; `hors-notes` pour `develop` → `main`. Un type déjà présent
  (posé à la main) n'est jamais remplacé.
- **`.github/workflows/pr-labels.yml`** : applique ces règles à chaque PR vers
  `develop` ou `main` (`pull_request_target`, script lu depuis la branche cible,
  aucun code de la PR exécuté).
- **`pr-checks.yml`** : job « Scripts des workflows », qui lance ces tests quand
  `.github/scripts/` ou les workflows concernés changent, et compte dans
  « All checks green ».
- **`deploy-prod.yml`** : job « Publier la Release », après un déploiement
  réussi déclenché par un tag : `gh release create --generate-notes`, précédé
  d'une ligne 🚀 et des images déployées. Une relance manuelle (retour arrière)
  ne touche pas aux Releases.
- **Documentation** : section « Notes de version » de `gitflow.md`, étape 5 de
  la publication dans `deploiement-prod.md`, règle du titre de PR dans
  `CLAUDE.md`.

Hors dépôt :

- **Labels créés** sur le dépôt : `nouveauté`, `amélioration`, `correction`,
  `sécurité`, `technique`, `hors-notes`, `front`, `back`, `infra` ;
  `documentation` et `dependencies` existaient ou sont ceux de Dependabot.
- **Les 87 PR fusionnées** (jusqu'à la #93) étiquetées avec les mêmes règles,
  pour que les notes de la v1.0.0 soient rangées : 39 nouveautés,
  10 améliorations, 3 corrections, 1 sécurité, 12 documentation, 11 technique,
  11 hors notes. Reclassements à la main : #1 et #3 (PR de test) hors notes,
  #17 en amélioration, #20, #23, #39, #59 et #87 en technique.
- **PR #94** (`develop` → `main`) étiquetée `hors-notes`.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 16 tests verts.
- Simulation du classement sur les 87 PR fusionnées avant de les étiqueter ;
  deux règles corrigées au vu du résultat (« Répartit » pris pour « Réparer »,
  « Corrections » non reconnu).
- Syntaxe YAML des workflows et de `release.yml` vérifiée.
- Non vérifiable avant le premier tag : la création de la Release elle-même.
  `pr-labels.yml` ne s'applique qu'une fois fusionné dans `develop`
  (`pull_request_target` lit le workflow de la branche cible).

## Commit

Voir la PR `claude/notes-de-version`.
