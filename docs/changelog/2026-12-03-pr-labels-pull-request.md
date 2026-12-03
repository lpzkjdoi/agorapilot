# 2026-12-03 — Étiquetage des PR : `pull_request` au lieu de `pull_request_target`

## Contexte

`pr-labels.yml`, ajouté par la PR #95 pour ranger les PR dans les notes de
version, n'a jamais démarré : chacune de ses exécutions s'est terminée en
« Startup failure », avec ce motif :

> GitHub restricts `pull_request_target` on public repositories by default.

Le dépôt est public, et GitHub y bloque par défaut ce déclencheur. Les tests du
script de classement passaient (PR checks), mais le workflow lui-même n'avait
jamais tourné avant sa fusion. Conséquence : ni la PR #107 ni les PR Dependabot
redirigées vers `develop` n'ont reçu de label de rubrique.

## Changements

- `.github/workflows/pr-labels.yml` : déclencheur `pull_request` au lieu de
  `pull_request_target`, permissions `pull-requests: write` et `issues: write`.
  Une PR venue d'un fork reçoit un jeton en lecture seule : l'échec d'écriture
  des labels (403) devient un avertissement, pas un échec du job.
- `docs/gitflow.md` : déclencheur à jour dans le tableau des workflows.

Écarté : autoriser `pull_request_target` par une politique Actions. Cela
assouplirait une protection que GitHub pose par défaut sur les dépôts publics,
sans rien apporter ici.

## Vérification

- Syntaxe YAML vérifiée.
- Avec `pull_request`, le workflow de la PR elle-même s'exécute : la PR de ce
  correctif doit être la première étiquetée automatiquement (cf. son résultat
  dans l'onglet Actions).
- La PR #107, fusionnée sans label, est étiquetée à la main.

## Commit

Voir la PR `claude/pr-labels-pull-request`.
