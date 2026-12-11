# 2026-12-11 — Notifications Discord branchées sur la production

## Contexte

Le code des notifications et leur passage dans le déploiement de prod étaient
prêts, mais sans webhook renseigné la production n'envoyait rien : ni programme
du jour, ni alerte d'échec de diffusion. La ligne restait ouverte dans la
feuille de route.

## Changements

Hors dépôt :

- Discord (fait par Maxime) : catégories **PRODUCTION** (`#alertes`,
  `#programme-du-jour`, nouveaux) et **PRÉPROD** (`#alertes-preprod`,
  `#programme-preprod`, anciens salons renommés, webhooks inchangés) ;
  `#essais-notifications` partagé. Choix : salons lus par Maxime seul, donc un
  seul serveur ; alertes et programme séparés pour que ceux de la prod ne se
  noient pas dans la préprod.
- GitHub : secrets `NOTIFICATIONS_DISCORD_{ALERTES,PROGRAMME,ESSAIS}_URL`
  ajoutés à l'environnement `production` (valeurs passées par l'entrée
  standard de `gh secret set`).
- Redéploiement de la v1.0.1, à la main, sans nouveau tag (run
  [48812360977](https://github.com/lpzkjdoi/agorapilot/actions/runs/48812360977)).

Dans le dépôt :

- `docs/notifications.md` : section « Salons », salon par environnement,
  port 8081 de la prod pour les endpoints `/admin/notifications/**`.
- `docs/deploiement-prod.md` : section « Notifications Discord » (secrets,
  redéploiement, vérification).
- `README.md` : ligne de la feuille de route cochée.

## Vérification

- `gh secret list --env production` : les trois secrets présents.
- Run « Deploy prod » en succès ; sur le VPS, conteneur `back` healthy et les
  trois variables présentes dans son environnement (valeurs non affichées).
- `POST /admin/notifications/test` lancé par Maxime depuis le VPS : cartes
  reçues dans les salons de prod.

## Commit

_voir PR_
