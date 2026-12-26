# Déploiement de la production

Runbook de la production AgoraPilot. Le pendant pour la préproduction est
[`deploiement-preprod.md`](./deploiement-preprod.md) ; ce document ne reprend que
ce qui diffère.

## Vue d'ensemble

```
develop ──(PR)──► main ──(tag vX.Y.Z)──► deploy-prod.yml
                                          ├─ check   : version X.Y.Z, tag contenu dans main
                                          ├─ build   : images prod-X.Y.Z (badge « X.Y.Z », nginx sans Swagger)
                                          ├─ scan    : Trivy, bloquant
                                          ├─ deploy  : SSH sur le VPS (environnement « production », sans approbation)
                                          └─ release : GitHub Release, notes générées
```

- **Machine** : le VPS de la préprod (`srv753950`), dans `/opt/agorapilot/prod`.
  Les deux stacks partagent le Traefik et le démon Docker, et rien d'autre : nom
  de projet, conteneurs, réseau interne, volumes, routeurs et port local sont
  distincts.
- **Domaine** : `agorapilot.fr`, et `www.agorapilot.fr` redirigé vers lui.
- **Images** : `ghcr.io/lpzkjdoi/agorapilot-{back,front}:prod-X.Y.Z`. Jamais de
  `latest` en production. La préprod a ses propres tags (`preprod-<sha>`).
  Bases minimales épinglées par digest : JRE jlink sur Alpine pour le back,
  nginx `slim` pour le front, `postgres:16` Alpine pour la base, éprouvées par
  Docker CI à chaque PR qui touche à leur recette.
- **Base** : initialisée en collation **ICU `fr-FR`** (`POSTGRES_INITDB_ARGS`),
  musl ne sachant trier que par octet. Le réglage ne joue qu'à la création du
  volume `db-data`.
- **Mémoire** : limites posées par le compose (back 768 Mo, base 256 Mo, front
  64 Mo), le VPS n'ayant que 3,9 Go sans swap.

| | Préproduction | Production |
|---|---|---|
| Déclencheur | fusion sur `develop` | tag `vX.Y.Z` sur `main` |
| Approbation | aucune | aucune : le tag suffit (création réservée aux admins) |
| Compose | `docker-compose.preprod.yaml` | `docker-compose.prod.yaml` |
| Dossier VPS | `/opt/agorapilot/preprod/repo` | `/opt/agorapilot/prod` |
| Profil Spring | `preprod` | `prod` |
| Back sur la boucle locale | `127.0.0.1:8080` | `127.0.0.1:8081` |
| Accès | filtré sur WireGuard (`X-Robots-Tag: noindex` en plus) | public |
| Swagger proxifié par nginx | oui | non (`nginx.prod.conf`) |
| App Meta | app de préprod, mode développement | app de production, mode Live |

## Mise en place (une seule fois)

### 1. DNS

Enregistrements **A** vers `46.202.175.115` :

- `agorapilot.fr`
- `www.agorapilot.fr`

Pas d'AAAA pour l'instant. Le certificat est obtenu par Traefik (TLS-ALPN) au
premier accès après le déploiement. `www` a son propre routeur et son propre
certificat : s'il manque au DNS, seul `www` est en erreur.

### 2. Dossier sur le VPS

Le compte `agorapilot` possède `/opt/agorapilot` : le workflow crée lui-même
`/opt/agorapilot/prod` au premier déploiement. Rien à faire en root.

### 3. App Meta de production

Une app distincte de celle de la préprod (cf.
[`configuration-meta.md`](./configuration-meta.md)), qui déclare :

- domaine de l'app : `agorapilot.fr` ;
- plateforme Site web : `https://agorapilot.fr/` ;
- URI de redirection OAuth : `https://agorapilot.fr/api/channels/facebook/callback`.

### 4. Environnement GitHub `production`

Settings → Environments → **New environment** → `production` :

- **Required reviewers** : aucun (retiré le 2026-12-03 : le tag suffit à
  déployer) ;
- **Deployment branches and tags** : règles `v*` (tag) et `main` (branche, pour
  les relances manuelles) ;
- **Variables** :

| Variable | Valeur |
|---|---|
| `PROD_HOST` | `agorapilot.fr` |
| `PROD_SSH_HOST` | `46.202.175.115` |
| `PROD_SSH_USER` | `agorapilot` (valeur par défaut, facultative) |
| `PROD_SSH_KNOWN_HOSTS` | sortie de `ssh-keyscan -H 46.202.175.115` (la même qu'en préprod) |
| `PROD_PATH` | `/opt/agorapilot/prod` (valeur par défaut, facultative) |
| `POSTGRES_DB`, `POSTGRES_USER` | `agorapilot` |
| `FACEBOOK_API_VERSION` | `v25.0` (facultative) |
| `FACEBOOK_CLIENT_ID`, `FACEBOOK_PAGE_ID` | app Meta et Page **de production** |
| `TZ` | `Europe/Paris` (facultative) |
| `AGORAPILOT_ADMIN_USERNAME` | premier compte administrateur |

- **Secrets** :

| Secret | Valeur |
|---|---|
| `SSH_PRIVATE_KEY` | clé de déploiement (la même qu'en préprod, ou une clé dédiée ajoutée à `authorized_keys`) |
| `POSTGRES_PASSWORD` | `openssl rand -hex 32`, **figé** dès le premier démarrage |
| `FACEBOOK_CLIENT_SECRET` | secret de l'app Meta de production |
| `AGORAPILOT_ADMIN_PASSWORD` | mot de passe provisoire du premier compte (12 caractères au moins) |
| `NOTIFICATIONS_DISCORD_*_URL` | facultatifs : salons Discord de la production |

Le contrat complet est dans [`.env.prod.example`](../.env.prod.example).

## Publier une version

1. Fusionner `develop` dans `main` par une PR (préprod validée).
2. Taguer le commit de fusion sur `main`, puis pousser le tag :

   ```bash
   git fetch origin && git tag -a v1.0.0 origin/main -m "v1.0.0" && git push origin v1.0.0
   ```

3. Le run « Deploy prod » construit et scanne les images, puis déploie sur le
   VPS, **sans approbation** : pousser le tag, c'est mettre en production. Claude
   ne pose un tag de version que sur demande explicite de Maxime pour cette
   version.
4. Le run vérifie que le back répond `UP` sur `127.0.0.1:8081`, puis que
   `https://agorapilot.fr` répond 200 depuis Internet.
5. Le job « Publier la Release » crée la GitHub Release du tag, avec des notes
   **générées par GitHub** : les PR fusionnées depuis la version précédente,
   rangées par rubriques (✨ Nouveautés, 💄 Améliorations, 🐛 Corrections…).
   Rien à rédiger : les rubriques viennent des labels des PR, cf.
   [`gitflow.md`](./gitflow.md#notes-de-version). Une relance manuelle ne crée
   ni ne modifie de Release.

Un tag qui n'est pas sur `main`, ou qui n'est pas de la forme `vX.Y.Z` (une
pré-version `-rc.1` par exemple), est refusé dès le job `check`.

## Revenir à une version précédente

Actions → Deploy prod → **Run workflow** (branche `main`), en saisissant la
version visée, par exemple `1.0.0`. Les images `prod-1.0.0` existant déjà, elles
sont redéployées telles quelles, sans rebuild.

⚠️ **Les migrations Flyway ne reviennent pas en arrière.** Une version plus
ancienne démarre sur le schéma de la plus récente. Hibernate en `validate`
tolère les colonnes et tables ajoutées, mais une colonne supprimée ou renommée
fera échouer le démarrage. Avant de publier une version qui contient une
migration destructive, s'assurer qu'aucun retour arrière ne sera nécessaire,
ou restaurer la base (cf. sauvegardes, à mettre en place).

⚠️ **Vers la v1.0.4 ou avant : retirer d'abord les droits `events:*`.** Ces
versions ne savent pas lire un compte qui les porte, et plus personne ne pourrait
se connecter. Dans psql (cf. [Exploitation](#exploitation)), juste avant le retour
arrière :

```sql
DELETE FROM user_permissions WHERE permission IN ('EVENTS_READ', 'EVENTS_WRITE');
```

La migration qui les attribue ne se rejoue pas : en revenant ensuite à la version
récente, les redonner en rejouant à la main les deux `INSERT` de
`V9__droits_evenements.sql`.

En dépannage depuis le VPS, le `.env.bak` laissé par chaque déploiement contient
l'`IMAGE_TAG` de la version précédente :

```bash
cd /opt/agorapilot/prod && cp .env.bak .env && docker compose -f docker-compose.prod.yaml up -d --no-build
```

## Exploitation

```bash
ssh -i ~/.ssh/agorapilot-deploy agorapilot@46.202.175.115
cd /opt/agorapilot/prod
docker compose -f docker-compose.prod.yaml ps
docker compose -f docker-compose.prod.yaml logs --tail=100 back
curl -s http://127.0.0.1:8081/actuator/health
```

Accès psql sans afficher de secret :

```bash
docker compose -f docker-compose.prod.yaml exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

### Notifications Discord

Les webhooks des salons de prod sont dans les secrets
`NOTIFICATIONS_DISCORD_{PROGRAMME,ALERTES,ESSAIS}_URL` de l'environnement
`production` (salons : cf. [`notifications.md`](./notifications.md#salons)).
Un secret modifié ne sert qu'après un redéploiement : relancer « Deploy prod »
à la main avec la version en ligne, sans nouveau tag :

```bash
gh workflow run deploy-prod.yml --ref main -f version=1.0.1
```

Puis vérifier depuis le VPS, avec la session ouverte comme dans
[Appeler l'API depuis le VPS](./deploiement-preprod.md#appeler-lapi-depuis-le-vps)
mais avec `B=http://127.0.0.1:8081` :

```bash
curl -s -H "$C" $B/admin/notifications/targets
curl -s -X POST -H "$C" -H "X-XSRF-TOKEN: $XSRF" $B/admin/notifications/test
```

Chaque carte doit porter `AgoraPilot · prod`.

### Scan Trivy

Les images `prod-X.Y.Z` passent un scan Trivy **bloquant** avant le
déploiement : une vulnérabilité HIGH ou CRITICAL pour laquelle un correctif
existe fait échouer le job `scan`, `deploy` est sauté et la version en ligne
reste en place. La carte Discord le signale (🛡️) et le détail est dans le
résumé du run.

Le même scan tourne, bloquant aussi, dans **Docker CI** sur chaque PR qui touche
aux images (Dockerfiles, confs nginx, compose, `pom.xml`, `.trivyignore`) : une
vulnérabilité apparaît d'ordinaire dans la PR qui l'apporte. Mais la base de
Trivy évolue : une CVE publiée entre la fusion et le tag bloque quand même le
déploiement. Dans ce cas :

1. **reconstruire** : les deux images passent `apk upgrade` à la construction,
   et une nouvelle version récupère les correctifs Alpine publiés depuis ;
   sinon, **monter** l'image de base (digest) ou la dépendance en cause, dans
   une PR vers `develop`, puis publier une nouvelle version ;
2. ou, si la CVE n'est pas exploitable dans AgoraPilot, la **déclarer** dans
   [`.trivyignore`](../.trivyignore), avec sa justification et une date de fin
   (`exp:`), puis publier une nouvelle version.

Un **retour arrière** (relance manuelle du workflow sur une version déjà
publiée) ne reconstruit rien et ne rescanne donc pas : il n'est jamais bloqué.
En préprod, le scan reste informatif.

### Annonce des déploiements

Chaque run « Deploy prod » se termine par le job `notify`, qui poste une carte
dans `#deploiements` (catégorie PRODUCTION), qu'il ait réussi ou non :

- **titre** : ce qui s'est passé (🚀 nouvelle version, 🎉 première mise en
  production, 🔁 redéploiement, ⏪ retour arrière, ❌ échec, ⏹️ annulation) ;
- **passage de version** en gras (`1.9.1 → 1.9.2`) et sa nature (corrective,
  mineure, majeure). La version précédente est lue dans l'`IMAGE_TAG` du
  `.env` du VPS avant le déploiement. En cas d'échec, si la production a été
  touchée ;
- 📝 **Changelog** : notes de la Release et comparaison des deux tags ;
- ⚠️ **À regarder** (Release ratée, version pourtant en ligne)
  ou 🧭 **Étapes en échec**, avec 🛡️ quand le scan Trivy a bloqué la version ;
- ⏱️ **Durée** du run ;
- 🔗 **Liens** : site et run.

Une ligne vide sépare chaque partie : Discord retirant les lignes vides en fin
de bloc, chacune se termine par un caractère invisible (`SPACER`).

Le webhook est le secret **de dépôt** `DISCORD_DEPLOIEMENTS_URL` (Settings →
Secrets and variables → Actions), et non un secret de l'environnement
`production` : le job `notify` doit pouvoir le lire même quand le déploiement
n'a pas eu lieu (build en échec), sans s'attacher à l'environnement. Sans ce
secret, la carte est seulement écrite dans le journal du job. Un envoi raté
laisse un avertissement sans faire échouer le run.

La carte est construite par
[`deploy-notification.mjs`](../.github/scripts/deploy-notification.mjs),
testé par `node --test '.github/scripts/*.test.mjs'` (job « Scripts des
workflows » de la CI des PR).

## Avant d'ouvrir la production

Hors du périmètre de ce workflow, et suivis dans la roadmap du README :

- sauvegardes de `db-data` et `media-data`, hors du VPS, avec une restauration testée ;
- sonde de disponibilité externe ;
- côté VPS (root) : redémarrage en attente, `PermitRootLogin`, swap.
