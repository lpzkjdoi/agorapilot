# Gitflow & CI/CD

Modèle de branches et conventions de déploiement du projet. Cette page est la référence ; elle est mise à jour quand le processus évolue.

## Branches

| Branche | Rôle | Déploiement |
|---|---|---|
| `main` | Reflète la **production**. Jamais de commit direct. Toujours déployable. | Tag `vX.Y.Z` → **prod** (sans approbation : le tag suffit) |
| `develop` | Branche d'**intégration**, toujours cohérente. Base de toutes les branches de travail. | Chaque merge → **preprod** (automatique) |
| `feature/*` | Une nouvelle fonctionnalité. Part de `develop`. | CI uniquement (tests / lint / build) |
| `fix/*` | Une correction non urgente. Part de `develop`. | CI uniquement |
| `hotfix/*` | Correction urgente en production. Part de `main`. | Après merge : voir cycle hotfix |
| `claude/*` | Travail produit par l'assistant. Se comporte comme une branche de travail (part de `develop`, sauf hotfix). | CI uniquement |

> Pas de branche `release/*` : phase de stabilisation jugée superflue pour la taille actuelle du projet.

## Schéma

```
main ──────●───────────────────●──────────►   (prod ; toujours déployable)
            \                  /│
             \         (merge / │ tag vX.Y.Z ──► déploiement PROD (automatique)
              \              / \│
develop ───●───●───●───●───●────●──────────►   (intégration ; déploiement PREPROD auto)
            \  /   \  /
   feature/* ●     ●     claude/* ...           (une branche par unité de travail)
```

## Cycle d'une modification

1. Brancher depuis `develop` : `feature/xxx`, `fix/xxx` (ou `claude/xxx`).
2. Pousser la branche → la CI tourne (back et/ou front selon les chemins modifiés).
3. **Ouvrir une Pull Request vers `develop`, prête à relire** (voir [Pull Requests](#pull-requests)).
4. Quand la revue est faite et la CI verte : merger dans `develop` en `--no-ff` → déploie la **preprod**.
5. Quand la preprod est validée : merger `develop` → `main`, puis **taguer** `vX.Y.Z` → déploie la **prod**, sans autre validation. Le tag est posé par Maxime, ou par Claude sur sa demande explicite pour cette version.

### Pull Requests

Toute PR est **créée prête à relire**, pas en draft : une PR s'ouvre quand la branche est
finie et testée, et la revue peut commencer aussitôt. La protection de branche (CI verte
requise) évite une fusion prématurée.

```bash
gh pr create --base develop --title "..." --body "..."
```

Le draft reste possible sur demande explicite, pour partager un travail en cours :

```bash
gh pr ready --undo <numéro>   # repasse en draft
gh pr ready <numéro>          # marque prête pour la revue
```

### Cycle hotfix

1. Brancher depuis `main` : `hotfix/xxx`.
2. Merger dans `main` **et** dans `develop` (pour ne pas perdre le correctif).
3. Taguer `vX.Y.(Z+1)` → déploie la prod.

## Versionnage

**SemVer** via tags `vX.Y.Z`. Un tag sur `main` promeut la version correspondante en production.

- `MAJOR` : changement incompatible.
- `MINOR` : fonctionnalité rétrocompatible.
- `PATCH` : correction rétrocompatible.

### Notes de version

Les notes de chaque version sont **générées automatiquement par GitHub**, sans
fichier à tenir : à la publication d'un tag, `deploy-prod.yml` crée la GitHub
Release avec `gh release create --generate-notes`. GitHub y liste les PR
fusionnées depuis la version précédente, une ligne par PR (son titre), sous des
rubriques définies dans [`.github/release.yml`](../.github/release.yml) :

| Rubrique | Label |
|---|---|
| ✨ Nouveautés | `nouveauté` |
| 💄 Améliorations | `amélioration` |
| 🐛 Corrections | `correction` |
| 🔒 Sécurité | `sécurité` |
| 📝 Documentation | `documentation` |
| 🔧 Technique | `technique` |
| 📦 Dépendances | `dependencies` (posé par Dependabot) |
| 🗂️ Autres changements | tout le reste |

Une PR qui porte `hors-notes` n'apparaît pas : c'est le cas de la PR qui
publie `develop` dans `main`, qui reprend toutes les autres.

**Les labels sont posés automatiquement** par `pr-labels.yml` à l'ouverture de
la PR et à chaque modification de son titre ou poussée, selon les règles de
[`.github/scripts/pr-labels.mjs`](../.github/scripts/pr-labels.mjs) :

- le **type** se lit d'abord dans le premier mot du titre (« Corriger » →
  correction, « Ajouter » → nouveauté, « Rendre » → amélioration…) ; une PR qui
  ne touche que des `.md` est rangée en documentation, une PR qui ne touche que
  l'outillage (`.github/`, Docker, compose) en technique ; à défaut, nouveauté ;
- les **zones** `front`, `back` et `infra` d'après les fichiers touchés.

Le workflow n'enlève jamais de label et ne repose pas de type sur une PR qui en
a déjà un : **pour corriger une rubrique, changer le label à la main** sur la
PR, avant la publication de la version.

Deux conséquences pour qui ouvre une PR :

- **le titre est une ligne des notes de version** : à l'infinitif, en français,
  compréhensible par qui utilise AgoraPilot (« Exporter une campagne en XLSX »,
  pas « Fix export » ni « Suite PR #82 ») ;
- un titre sans verbe reconnu tombe en « Nouveautés » : vérifier le label posé.

Les PR fusionnées avant la mise en place (jusqu'à la #93) ont été étiquetées
une fois pour toutes le 2026-12-03, avec les mêmes règles et quelques
reclassements à la main.

## Intégration continue

| Workflow | Fichier | Déclencheurs | Étapes |
|---|---|---|---|
| PR checks | `.github/workflows/pr-checks.yml` | PR vers `develop`, `main` | Détecte ce que la PR touche, appelle les CI concernées, publie le statut **`All checks green`** |
| Back CI | `.github/workflows/ci.yml` | push sur `main`, `develop` (chemins `apps/back/**`) + appel par PR checks | `mvn verify` (build + tests + jar), upload du jar |
| Front CI | `.github/workflows/front-ci.yml` | push sur `main`, `develop` (chemins `apps/front/**`) + appel par PR checks | `npm ci`, lint, tests Vitest, build prod |
| Deploy preprod | `.github/workflows/deploy-preprod.yml` | push sur `develop` (chemins `apps/**`, compose preprod) + manuel | Publie les images `preprod-<sha>` sur GHCR, scan Trivy (non bloquant en préprod), régénère le `.env` du VPS, `pull` + `up -d`, vérifie la santé |
| Deploy prod | `.github/workflows/deploy-prod.yml` | tag `vX.Y.Z` contenu dans `main` + manuel (retour arrière) | Publie les images `prod-X.Y.Z`, scan Trivy **bloquant** (cf. [`deploiement-prod.md`](./deploiement-prod.md#scan-trivy)), puis même déploiement SSH dans `/opt/agorapilot/prod` (cf. [`deploiement-prod.md`](./deploiement-prod.md)), puis publie la GitHub Release du tag avec des notes générées |
| PR labels | `.github/workflows/pr-labels.yml` | ouverture, édition, poussée d'une PR vers `develop`, `main` (`pull_request`) | Pose les labels de type et de zone qui rangent la PR dans les notes de version (cf. [Notes de version](#notes-de-version)) |

Les montées de dépendances sont proposées en PR **vers `develop`** par Dependabot
([`.github/dependabot.yml`](../.github/dependabot.yml), `target-branch: develop`),
chaque lundi, pour npm, Maven et les actions GitHub. Dependabot ne lit sa
configuration que sur `main`, la branche par défaut : un changement de
`dependabot.yml` ne prend effet qu'une fois la version suivante publiée. Ces PR passent par « PR checks » comme les autres :
une montée qui casse les tests ne peut pas être fusionnée.

### Pourquoi un workflow « PR checks »

Back CI et Front CI sont filtrés par chemin, pour ne pas payer une CI Java sur
une modification de CSS. Mais un statut filtré ne s'exécute pas du tout quand le
chemin ne correspond pas : déclaré obligatoire dans la protection de branche, il
resterait indéfiniment « en attente » et bloquerait la PR.

`pr-checks.yml` lève cette contradiction. Il est seul déclenché sur
`pull_request`, compare la PR au point de divergence avec sa branche cible,
n'appelle que les CI utiles (y compris les tests des scripts de workflow,
`.github/scripts/`), puis publie **un statut unique qui, lui, s'exécute
toujours** : `All checks green`. Il échoue dès qu'une vérification appelée a
échoué ou a été annulée ; un job simplement sauté (rien à vérifier de ce côté)
est un succès.

### Protection de branche

`develop` et `main` sont protégées : pas de poussée directe, et fusion
conditionnée à un seul statut obligatoire, **`All checks green`**. C'est
volontairement le seul : ajouter demain une CI (mobile, e2e, scan de sécurité)
suffit à la rendre bloquante sans retoucher la configuration du dépôt.

Réglage côté GitHub — *Settings → Rules → Rulesets*, **un ruleset par
branche** (scindé le 2026-12-03) :

| Réglage | `develop` | `main` |
|---|---|---|
| Restrict deletions | ✔ | ✔ |
| Block force pushes | ✔ | ✔ |
| Require a pull request before merging | ✔ | ✔ |
| Méthodes de fusion autorisées | merge, squash, rebase | **merge uniquement** |
| Require status checks to pass | ✔ → `All checks green` | ✔ → `All checks green` |
| Require branches to be up to date before merging | ✔ | **non** |

Pourquoi `main` diffère :

- **Pas de branche à jour exigée.** `main` ne reçoit que `develop` (et les
  hotfix). Après chaque publication, il lui manque seulement le commit de
  fusion de la version précédente, sans aucun fichier : exiger une branche à
  jour imposait une PR de synchronisation `main` → `develop` avant chaque
  version (la #112 pour la v1.0.1), pour rien. La CI d'une PR teste de toute
  façon le résultat de la fusion avec la cible. Sur `develop`, où plusieurs
  PR arrivent en parallèle, la règle reste utile : « Update branch » la
  satisfait.
- **Fusion par « Merge » uniquement.** Un squash ou un rebase de `develop`
  dans `main` créerait des commits que `develop` n'a pas : les deux branches
  divergeraient.

C'est **le seul mécanisme de protection des branches** : la protection
« classique » qui restait sur `main` (onglet Branches) a été supprimée le
2026-12-03. Elle verrouillait `main` en lecture seule et exigeait un statut
`Back CI / back-tests` disparu, ce qui bloquait la première publication.

**Tags de version** — deux rulesets sur `refs/tags/v*` :

| Ruleset | Règles | Contournement |
|---|---|---|
| Tags de version immuables | suppression, modification et force-push interdits | aucun, admins compris |
| Création des tags de version | création interdite | rôle Repository admin |

Un tag publié désigne donc pour toujours le commit déployé : un retour arrière
(`workflow_dispatch` de « Deploy prod ») redéploie exactement cette version. Un
tag poussé par erreur ne peut pas être retiré : la version suivante le remplace.

> **Le lint front est bloquant** depuis le 2026-07-25, le code ayant été aligné sur les règles. La seule exception est documentée sur place, dans `navbar-button.component.ts` : ce composant s'applique en attribut sur un `<button>` natif, là où `@angular-eslint/component-selector` attend un sélecteur d'élément.

## Déploiement

Cible retenue : **images Docker publiées sur GHCR**, puis déploiement par **SSH sur le VPS** (`docker compose pull && up -d`).

- **Preprod** : automatique à chaque merge sur `develop`.
- **Prod** : sur tag `vX.Y.Z`, avec un GitHub Environment `production` limité aux tags `v*` et à `main` (sans approbation depuis le 2026-12-03 : le tag suffit).

Le socle de la préproduction est en place : Dockerfiles de production, compose dédié
branché sur le Traefik du VPS, et contrat de variables d'environnement. Le déploiement
manuel reste décrit dans **[`deploiement-preprod.md`](./deploiement-preprod.md)**, qui
documente aussi le déploiement automatique.

**Preprod : automatisée.** `deploy-preprod.yml` publie les deux images sur GHCR
(taguées au SHA du commit), régénère le `.env` du VPS depuis l'environnement GitHub
`preprod`, puis `docker compose pull && up -d --no-build`. Plus aucun build sur le
VPS, dont le vCPU unique s'en accommodait mal.

**Prod : workflow en place** (2026-11-18), jamais encore exécuté. `deploy-prod.yml`
refuse un tag absent de `main` ou hors SemVer, construit les images `prod-X.Y.Z`,
puis déploie (sans approbation depuis le 2026-12-03). Une relance manuelle
avec une version existante redéploie ses images sans rebuild (retour arrière).
Runbook : [`deploiement-prod.md`](./deploiement-prod.md).

Prérequis avant le premier déploiement prod :
- ~~Migrations de base versionnées (Flyway) en remplacement de `ddl-auto: update`.~~ Fait le 2026-10-24.
- ~~Authentification applicative : la chaîne de filtres actuelle est permissive.~~ Socle livré le 2026-10-24 (comptes, sessions, refus par défaut) ; l'administration des comptes suit.
- **Une image par environnement, assumée comme telle.** C'est déjà le cas de fait
  depuis le badge d'environnement : `build-info.ts` fige l'environnement servi
  dans le bundle front. Ce qu'il reste à en tirer relève de la **surface
  exposée**, pas du poids — l'image prod ne sera pas plus légère, l'image
  preprod a le droit d'être plus grasse. **Fait le 2026-11-18** : un `nginx.prod.conf`
  sans le proxy Swagger (`/swagger-ui/`, `/v3/api-docs`), conservé en preprod
  parce que c'est un environnement de test.
- **Des tags d'image porteurs de l'environnement** (**fait le 2026-11-18**) : `agorapilot-front:preprod-<sha>`
  et `agorapilot-front:prod-<version>`, au lieu de l'`IMAGE_TAG` commun actuel.
  Une image dont l'environnement est figé dedans mais pas dans son nom se déploie
  un jour au mauvais endroit, et le badge affichera « preprod » en production.
- **Des images de base épinglées par digest** (**fait le 2026-11-21**, cf.
  [changelog](./changelog/2026-11-21-images-prod-legeres.md)). C'est le prix de l'image par
  environnement : l'artefact validé en preprod n'est plus celui qui tourne en
  prod, donc tout ce qui bouge entre deux builds du même arbre git devient une
  source de « ça marchait en preprod ». Le lockfile couvre npm ; le digest couvre
  les images de base (`alpine`, `eclipse-temurin`, `maven`, `node`, `nginx`,
  `postgres`), dont les tags glissent. Docker CI (`docker-ci.yml`) construit et
  éprouve les images de prod à chaque PR qui touche à leur recette.

## Recommandations d'outillage GitHub

- **Protection de branches** sur `main` et `develop` : CI verte requise avant merge (rulesets actifs, un par branche depuis le 2026-12-03).
- Pull Requests **obligatoires**, ouvertes prêtes à relire, pour toute contribution destinée
  à `develop` / `main`, afin de conserver la trace et la revue.

### GitHub CLI (`gh`)

`gh` est l'outil de référence du projet pour tout ce qui relève de la plateforme (PR, CI,
issues), là où `git` ne couvre que le dépôt. Installation et connexion, une seule fois par
poste :

```bash
brew install gh
gh auth login --hostname github.com --git-protocol ssh --web
```

`gh auth login` est interactif (code à coller sur github.com) : il doit être lancé
manuellement. Vérifier ensuite avec `gh auth status` que le compte actif est bien celui qui
a les droits d'écriture sur le dépôt. Commandes courantes une fois connecté :

| Besoin | Commande |
|---|---|
| Créer la PR | `gh pr create --base develop` |
| Voir l'état d'une PR | `gh pr view <numéro>` |
| Suivre la CI en cours | `gh run watch` |
| Lire les logs d'un job en échec | `gh run view --log-failed` |
