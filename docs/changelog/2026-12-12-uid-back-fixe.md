# 2026-12-12 — Utilisateur du back à UID/GID fixes (préprod en panne depuis le 2026-12-11)

## Contexte

Depuis la fusion du scan Trivy bloquant (PR #123), les trois déploiements de
préprod du 2026-12-11 échouaient : le back restait `unhealthy` et refusait de
démarrer avec `Racine de stockage des médias non accessible en écriture :
/var/lib/agorapilot/media`.

En cause, `apk upgrade`, ajouté pour appliquer les correctifs d'Alpine. Le
correctif de busybox (1.37.0-r31 → r32) crée le compte système `klogd`, qui prend
l'UID 100 et le GID 101. Comme `adduser -S` choisit le premier identifiant libre,
l'utilisateur `agorapilot` passait de 100:101 à 101:102. Or les volumes de
médias déjà créés, en préprod comme en prod, appartiennent à 100:101. Docker ne
recopie les permissions de l'image que dans un volume vide.

La v1.0.3 aurait cassé la prod de la même façon : le volume
`agorapilot-prod_media-data` appartient lui aussi à 100:101. La publication de
la v1.0.3 a été suspendue en attendant ce correctif.

## Changements

- `apps/back/Dockerfile` : `agorapilot` créé avec `-u 100` / `-g 101`
  explicites, **avant** `apk upgrade`. `klogd` prend ensuite les
  identifiants libres suivants (101:102).
- `.github/workflows/docker-ci.yml` : nouvelle étape « Utilisateur applicatif
  (UID/GID des volumes) », qui échoue si l'image ne tourne pas en `100:101`.

Le front n'est pas concerné : son utilisateur `nginx` existe déjà dans l'image
de base et n'a aucun volume.

## Vérification

- Sur le VPS, dans un conteneur jetable de la même base Alpine épinglée : la
  séquence `addgroup -g 101` / `adduser -u 100` puis `apk upgrade` donne bien
  `agorapilot` = 100:101 et `klogd` = 101:102.
- Propriétaire des volumes constaté : `100:101` pour
  `agorapilot-preprod_media-data` et `agorapilot-prod_media-data`.
- Docker CI (construction de l'image, nouvelle étape, stack de prod de bout en
  bout) et déploiement de la préprod après fusion.
