# 2026-12-03 — Mise en production au tag, sans approbation

## Contexte

« Deploy prod » démarrait au tag, mais le job de déploiement attendait
l'approbation de l'environnement GitHub `production` (relecteur obligatoire :
Maxime), une étape manuelle de plus à chaque version. Maxime a choisi que **la
création du tag suffise** à mettre en production.

Contrepartie discutée : Claude pose les tags avec le jeton `gh` de Maxime ;
sans approbation, le tag devient le seul déclencheur. D'où une règle explicite
pour Claude dans `CLAUDE.md`.

## Changements

Hors dépôt :

- Environnement `production` : relecteur obligatoire retiré (`PUT
  /environments/production`, `reviewers: []`). Conservés : déploiement limité
  au tag `v*` et à la branche `main`, secrets et variables (4 et 10).

Dans le dépôt :

- `CLAUDE.md` : Claude ne pose jamais de tag de version sans une demande
  explicite de Maxime pour cette version précise.
- `deploy-prod.yml` (commentaires), `docs/deploiement-prod.md`,
  `docs/gitflow.md` : plus d'étape « Review deployments ».

Restent en place : tag sur `main` et en SemVer vérifiés par le job `check`,
création des tags `v*` réservée aux admins, tags immuables, images construites
et scannées avant le déploiement, contrôles de santé après.

## Vérification

- `GET /environments/production` : seule règle restante, `branch_policy`
  (`branch:main`, `tag:v*`) ; Settings → Environments affiche « 1 protection
  rule ».
- Effet à constater à la prochaine version : le run enchaîne du tag à la
  Release sans attente.

## Commit

Voir la PR `claude/deploiement-sans-approbation`.
