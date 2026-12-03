# 2026-12-03 — Dependabot vers `develop`, protections de `main` et des tags de version

## Contexte

Première publication (v1.0.0) : la fusion de `develop` dans `main` (PR #94) a
révélé trois choses.

1. **`main` était verrouillée** par une protection de branche « classique »,
   antérieure au ruleset et absente de la documentation : « Lock branch »
   activé (lecture seule) et statut requis `Back CI / back-tests`, un nom qui
   n'existe plus depuis PR checks. GitHub refusait la fusion (« Cannot change
   this locked branch »).
2. **Rien ne protégeait les tags `v*`**, alors que `deploy-prod.yml` se
   déclenche sur eux et que le retour arrière redéploie une version par son tag.
3. **Dependabot ne lit sa configuration que sur `main`**. Dès la fusion, il a
   ouvert 11 PR **vers `main`** (sans `target-branch`, il vise la branche par
   défaut), court-circuitant `develop` et la préprod.

## Changements

Hors dépôt (avec Maxime, dans le navigateur et par l'API GitHub) :

- Suppression de la protection classique de `main`. Le ruleset « develop &
  main » reste seul en place (suppression et force-push interdits, PR
  obligatoire, « All checks green » exigé sur une branche à jour).
- Ruleset **« Tags de version immuables »** sur `refs/tags/v*` : suppression,
  modification et force-push interdits, sans contournement possible.
- Ruleset **« Création des tags de version »** sur `refs/tags/v*` : création
  réservée au rôle Repository admin.
- Les 11 PR Dependabot ouvertes vers `main` (#96 à #106) **redirigées vers
  `develop`** plutôt que fermées : pour Dependabot, fermer une PR revient à
  ignorer cette version.

Dans le dépôt :

- `.github/dependabot.yml` : `target-branch: develop` pour npm, Maven et les
  actions GitHub.
- `docs/gitflow.md` : Dependabot vise `develop` et ne lit sa configuration que
  sur `main` ; le ruleset est le seul mécanisme de protection des branches ;
  tableau des rulesets de tags.

## Vérification

- `gh api repos/lpzkjdoi/agorapilot/branches/main/protection` répond « Branch
  not protected » ; les règles effectives de `main` restent celles du ruleset
  (`deletion`, `non_fast_forward`, `pull_request`, `required_status_checks`).
  La PR #94 est passée de « BLOCKED » à « CLEAN », puis a été fusionnée.
- Les deux rulesets de tags apparaissent actifs dans Settings → Rulesets. Pas
  de test avec un faux tag : il serait devenu impossible à supprimer. Le tag
  `v1.0.0` a été créé sans contournement manuel, par le compte admin.
- `dependabot.yml` relu : les trois écosystèmes visent `develop`. L'effet ne
  sera visible qu'une fois ce fichier sur `main`, à la version suivante.

## Commit

Voir la PR `claude/dependabot-develop`.
