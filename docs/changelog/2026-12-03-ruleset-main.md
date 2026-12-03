# 2026-12-03 — Un ruleset par branche : `main` sans exigence de branche à jour

## Contexte

Le ruleset « develop & main » exigeait, pour les deux branches, qu'une PR soit
à jour de sa cible. Après la v1.0.0, `main` contenait le commit de fusion de la
#94, absent de `develop` : la PR de la v1.0.1 (#111) était « BEHIND », et il a
fallu ramener `main` dans `develop` par une PR sans aucun fichier modifié
(#112). Ce détour se serait répété à chaque version, sans rien protéger :
`main` ne reçoit que `develop`, et la CI d'une PR teste déjà le résultat de la
fusion avec la cible.

## Changements

Hors dépôt (API GitHub, constaté dans Settings → Rulesets avec Maxime) :

- Nouveau ruleset **« main »** : suppression et force-push interdits, PR
  obligatoire, fusion par **« Merge » uniquement**, « All checks green » exigé,
  **branche à jour non exigée**. Créé avant de retirer `main` de l'ancien
  ruleset : `main` n'est jamais restée sans protection.
- L'ancien ruleset, renommé **« develop »**, ne vise plus que `develop` ; il
  garde l'exigence de branche à jour.

Dans le dépôt : section « Protection de branche » de `docs/gitflow.md`
(tableau par branche et raisons des différences).

## Vérification

Règles effectives lues par `GET /repos/lpzkjdoi/agorapilot/rules/branches/<branche>` :

- `main` : deletion, non_fast_forward, pull_request (merge), required_status_checks (strict = false) ;
- `develop` : deletion, non_fast_forward, pull_request (merge, squash, rebase), required_status_checks (strict = true).

Effet attendu à la prochaine version : la PR `develop` → `main` est
fusionnable sans synchronisation préalable.

## Commit

Voir la PR `claude/ruleset-main`.
