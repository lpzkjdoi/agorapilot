# 2026-12-11 — Annonce des déploiements en production sur Discord

## Contexte

Maxime veut être prévenu sur Discord à chaque mise en production, avec un
message de réussite, le passage de version, un lien vers le changelog et
toute autre information utile. Jusqu'ici, seul le run GitHub Actions et la
Release en gardaient la trace.

## Changements

- `.github/scripts/deploy-notification.mjs` : construit la carte Discord d'un
  run « Deploy prod » et la poste sur le webhook.
  - Titre selon l'issue : 🚀 nouvelle version, 🎉 première mise en
    production, 🔁 redéploiement, ⏪ retour arrière (orange), ❌ échec (rouge),
    ⏹️ annulation.
  - Passage de version `1.9.1 → 1.9.2` et sa nature (corrective, mineure,
    majeure).
  - 📝 Changelog : notes de la Release et comparaison des deux tags ;
    📦 Au programme : les PR de la Release, par rubrique, sans auteurs, coupées
    à la limite de Discord avec le nombre de PR restantes.
  - Déclencheur (tag ou relance manuelle) et auteur, durée du run, images
    construites ou réutilisées, étapes en échec (un scan Trivy ou une Release
    ratée est signalé même si la version est en ligne), liens vers le site et
    le run, commit en pied de carte.
  - En échec, dit si la production a été touchée : rien n'a bougé si le build
    a échoué, à vérifier si l'échec vient du déploiement sur le VPS.
  - Aucune mention (`allowed_mentions` vide) ; un envoi raté laisse un
    avertissement sans faire échouer le run.
- `deploy-prod.yml` :
  - étape « Relever la version en ligne » dans `deploy` : lit l'`IMAGE_TAG` du
    `.env` du VPS avant de le remplacer (sortie `previous`) ;
  - job `notify`, `if: always()`, après tous les autres : récupère la Release,
    le début du run et le commit du tag, puis lance le script.
- Webhook : secret **de dépôt** `DISCORD_DEPLOIEMENTS_URL`, lisible même quand
  `deploy` n'a pas tourné, sans rattacher `notify` à l'environnement
  `production`.
- `docs/deploiement-prod.md` (section « Annonce des déploiements ») et
  `docs/notifications.md` (salon `#deploiements`).

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 38 tests verts, dont 24 pour la
  notification (passages de version, retour arrière, redéploiement, première
  mise en ligne, échecs de build, de vérification et de déploiement, scan ou
  Release en échec, résumé et coupe des notes).
- Commande de relevé de version exécutée sur le VPS : renvoie `1.0.1`.
- Script exécuté à blanc avec les notes réelles de la Release v1.0.1 : carte
  conforme (rubriques, PR, liens).
- Le job `notify` lui-même ne tournera qu'au prochain run « Deploy prod ».

## Commit

_voir PR_
