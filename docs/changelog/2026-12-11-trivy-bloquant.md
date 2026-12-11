# 2026-12-11 — Scan Trivy bloquant avant la production

## Contexte

Dernier point du durcissement pour une exposition publique : le scan Trivy des
images tournait en préprod et en prod, mais sans jamais rien empêcher
(`exit-code: 0`, job en `continue-on-error`, `deploy` indépendant du scan).

## Changements

- `deploy-prod.yml` : le scan échoue sur une vulnérabilité HIGH/CRITICAL
  corrigeable et `deploy` en dépend. Une relance manuelle (retour arrière), qui
  ne reconstruit pas les images, ne rescanne pas et n'est donc jamais bloquée.
- `docker-ci.yml` : même scan, bloquant, sur les images construites par la PR,
  pour qu'une vulnérabilité apparaisse dans la PR qui l'apporte plutôt qu'au
  tag. Les deux images sont scannées avant d'échouer ; rapports dans le résumé.
- `pr-checks.yml` : Docker CI se déclenche aussi sur `.trivyignore` et
  `deploy-prod.yml`.
- `deploy-preprod.yml` : scan toujours informatif, mais lit `.trivyignore`.
- `.trivyignore` : exceptions, vide pour l'instant ; chaque entrée porte une
  justification et une date de fin (`exp:`).
- Carte Discord (`deploy-notification.mjs`) : un déploiement sauté à cause du
  scan l'annonce (🛡️), deux tests ajoutés.
- Dockerfiles back et front : `apk upgrade --no-cache` dans l'étape finale.
  Le premier passage du scan bloquant a trouvé, dans les deux images (donc
  dans la v1.0.2 en ligne), 7 vulnérabilités HIGH corrigées en amont :
  busybox (CVE-2026-140044) et OpenSSL (CVE-2026-107494, CVE-2026-124709),
  sur Alpine 3.24.4.
- Docker CI écrit aussi le rapport dans le journal du job, lisible par
  `gh run view --log`.
- Doc : section « Scan Trivy » de `deploiement-prod.md` (que faire quand il
  bloque), `gitflow.md`, ligne du durcissement cochée dans le `README.md`.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 39 tests verts.
- Syntaxe YAML des workflows vérifiée.
- Docker CI de la PR : premier passage rouge (les 7 vulnérabilités
  ci-dessus dans chaque image), puis vert après `apk upgrade`.

## Commit

_voir PR_
