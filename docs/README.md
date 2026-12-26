# Documentation AgoraPilot

Ce dossier centralise la documentation technique du projet qui ne trouve pas naturellement sa place dans le code lui-même.

## Structure

- [`gitflow.md`](./gitflow.md) — modèle de branches, cycle de contribution, versionnage et conventions CI/CD. Référence mise à jour quand le processus évolue.
- [`deploiement-preprod.md`](./deploiement-preprod.md) — runbook de la préproduction sur VPS : prérequis, variables d'environnement, commandes de déploiement et vérifications.
- [`deploiement-prod.md`](./deploiement-prod.md) — runbook de la production : mise en place (DNS, app Meta, environnement GitHub `production`), publication d'une version par tag, retour arrière, exploitation.
- [`notifications.md`](./notifications.md) — notifications Discord et webhook : ce qui est notifié, architecture (factory de senders), configuration des salons, vérification et ajout d'un canal.
- [`configuration-meta.md`](./configuration-meta.md) — configurer l'app Meta du canal Facebook (identifiants, URI de redirection, permissions, rôles, mode Live) et dépanner la connexion de la Page.
- [`changelog/`](./changelog) — un compte-rendu par tâche/évolution significative : contexte, changements, vérification effectuée, lien vers le commit correspondant. Une nouvelle entrée est ajoutée à chaque tâche de développement.
- [`proposals/`](./proposals) — propositions d'architecture validées sur le principe mais pas encore mises en œuvre, à ressortir le moment venu.

## Changelog

| Date | Sujet | Commit |
|---|---|---|
| 2026-07-12 | [Suppression de Tailwind CSS](./changelog/2026-07-12-remove-tailwind-css.md) | [`8fa2721`](https://github.com/lpzkjdoi/agorapilot/commit/8fa2721f1eb09ced7c881e66c3e04486fc0a67c3) |
| 2026-07-15 | [Durcissement du renouvellement du token Facebook](./changelog/2026-07-15-facebook-token-renewal-hardening.md) | [`30b31d4`](https://github.com/lpzkjdoi/agorapilot/commit/30b31d4c4850f1a1124010c04415317e3ec4d3b0) |

## Propositions

| Date | Sujet | Statut |
|---|---|---|
| 2026-12-26 | [Entité « Événement »](./proposals/2026-12-26-entite-evenement.md) | Réalisée (3 étapes sur 3) |
| 2026-10-24 | [Comptes applicatifs et droits](./proposals/2026-10-24-comptes-et-droits.md) | Mise en œuvre terminée (5 étapes) |
| 2026-09-24 | [Fonctionnalités IA et traitement des mails](./proposals/2026-09-24-ai-features-and-email-intake.md) | En attente |
| 2026-07-18 | [CI/CD : Front CI, durcissement Back CI et gitflow](./changelog/2026-07-18-cicd-pipelines-gitflow.md) | _(voir branche `develop`)_ |
| 2026-07-20 | [Migration de la navbar (gauche → haut)](./changelog/2026-07-20-navbar-top-migration.md) | _(voir branche `claude/session-xfe1tv`)_ |
| 2026-07-20 | [Tests unitaires des composants front + convention](./changelog/2026-07-20-front-unit-tests.md) | _(voir branche `claude/session-xfe1tv`)_ |
| 2026-07-20 | [Règles de fonctionnement persistantes (CLAUDE.md)](./changelog/2026-07-20-persistent-rules-claude-md.md) | _voir PR_ |
| 2026-07-20 | [Lien vers la maquette Figma dans CLAUDE.md](./changelog/2026-07-20-lien-maquette-figma.md) | _voir PR_ |
| 2026-07-25 | [Socle de préproduction : Dockerfiles, compose dédié et variables d'environnement](./changelog/2026-07-25-preprod-docker-compose.md) | [`d060f7e`](https://github.com/lpzkjdoi/agorapilot/commit/d060f7e) |
| 2026-07-25 | [Corrections issues de la première mise en service de la préproduction](./changelog/2026-07-25-corrections-post-mise-en-service.md) | [`4d7d4ec`](https://github.com/lpzkjdoi/agorapilot/commit/4d7d4ec) |
| 2026-07-25 | [Accès à la préproduction restreint au réseau WireGuard](./changelog/2026-07-25-preprod-acces-vpn.md) | _voir PR_ |
| 2026-07-25 | [Développer le front en local contre le back de préproduction](./changelog/2026-07-25-front-local-vers-back-preprod.md) | _voir PR_ |
| 2026-07-25 | [Migration des tests front de Karma/Jasmine vers Vitest](./changelog/2026-07-25-migration-vitest.md) | _voir PR_ |
| 2026-07-25 | [CI : porte d'entrée des PR et déploiement automatique de la préproduction](./changelog/2026-07-25-ci-pr-gate-deploiement-preprod.md) | _voir PR_ |
| 2026-07-25 | [Header : reprise du style de la maquette Figma](./changelog/2026-07-25-header-maquette-figma.md) | _voir PR_ |
| 2026-08-07 | [Page Publications](./changelog/2026-08-07-page-publications.md) | _voir PR_ |
| 2026-08-14 | [Système de notifications côté front](./changelog/2026-08-14-notifications-front.md) | _voir PR_ |
| 2026-08-15 | [GitHub CLI et règle des Pull Requests en draft](./changelog/2026-08-15-gh-cli-pr-draft.md) | _voir PR_ |
| 2026-08-15 | [Loader de la maquette et états de chargement](./changelog/2026-08-15-loader-maquette.md) | _voir PR_ |
| 2026-08-22 | [Favicon AgoraPilot](./changelog/2026-08-22-favicon-agorapilot.md) | _voir PR_ |
| 2026-08-22 | [Diffusion immédiate d'une publication sur Facebook](./changelog/2026-08-22-publication-facebook-immediate.md) | _voir PR_ |
| 2026-08-22 | [Indicateur d'environnement dans le bandeau](./changelog/2026-08-22-indicateur-environnement.md) | _voir PR_ |
| 2026-08-22 | [Une image par environnement : prérequis prod et commentaires](./changelog/2026-08-22-image-par-environnement.md) | _voir PR_ |
| 2026-08-22 | [Correctif : `GET /api/occurrences/weekly` renvoyait un JSON tronqué](./changelog/2026-08-22-fix-recursion-occurrences-weekly.md) | _voir PR_ |
| 2026-08-23 | [Médiathèque — socle back : entité, stockage et API](./changelog/2026-08-23-mediatheque-socle-back.md) | _voir PR_ |
| 2026-08-23 | [Médiathèque — page dédiée côté front](./changelog/2026-08-23-mediatheque-page-front.md) | _voir PR_ |
| 2026-08-23 | [Médiathèque — rattachement aux publications et diffusion Facebook](./changelog/2026-08-23-mediatheque-publications-facebook.md) | _voir PR_ |
| 2026-09-21 | [Diffusion planifiée — socle back (planification + ordonnanceur)](./changelog/2026-09-21-diffusion-planifiee-back.md) | _voir PR_ |
| 2026-09-22 | [Page Campagnes](./changelog/2026-09-22-page-campagnes.md) | _voir PR_ |
| 2026-09-22 | [Clôturer une campagne](./changelog/2026-09-22-cloture-campagne.md) | _voir PR_ |
| 2026-09-22 | [Rattacher une publication à une campagne](./changelog/2026-09-22-rattacher-publication-campagne.md) | _voir PR_ |
| 2026-09-25 | [Fiabiliser l'ordonnanceur de diffusion](./changelog/2026-09-25-fiabiliser-ordonnanceur.md) | _voir PR_ |
| 2026-09-25 | [Créneaux de diffusion — socle back](./changelog/2026-09-25-creneaux-diffusion-back.md) | _voir PR_ |
| 2026-09-25 | [Écran de programmation : bouton « Programmer » et page Calendrier](./changelog/2026-09-25-ecran-programmation.md) | _voir PR_ |
| 2026-09-26 | [Reprendre une diffusion en échec, motif lisible des refus Facebook](./changelog/2026-09-26-reprise-diffusion-echec.md) | _voir PR_ |
| 2026-10-16 | [Suspendre le canal Facebook quand le compte est bloqué](./changelog/2026-10-16-suspension-canal-facebook.md) | _voir PR_ |
| 2026-10-24 | [Tableau de bord branché sur des données réelles](./changelog/2026-10-24-tableau-de-bord-donnees-reelles.md) | _voir PR_ |
| 2026-10-24 | [Modifier et supprimer une publication](./changelog/2026-10-24-crud-publications.md) | _voir PR_ |
| 2026-10-24 | [Migrations de schéma versionnées (Flyway)](./changelog/2026-10-24-flyway.md) | _voir PR_ |
| 2026-10-24 | [Comptes et authentification — socle](./changelog/2026-10-24-authentification.md) | _voir PR_ |
| 2026-10-24 | [Administration des comptes et journal de sécurité](./changelog/2026-10-24-administration-comptes.md) | _voir PR_ |
| 2026-10-24 | [Vérification des publications et actions selon les droits](./changelog/2026-10-24-verification-et-droits.md) | _voir PR_ |
| 2026-10-24 | [Traçabilité : auteurs et journal des actions](./changelog/2026-10-24-tracabilite.md) | _voir PR_ |
| 2026-10-27 | [Connexion du canal Facebook depuis l'interface](./changelog/2026-10-27-connexion-facebook-interface.md) | _voir PR_ |
| 2026-10-27 | [Jalon v1.0 : ce qui manque pour la mise en production](./changelog/2026-10-27-jalon-v1.md) | _voir PR_ |
| 2026-11-09 | [Programmer une publication à plusieurs dates](./changelog/2026-11-09-programmation-multi-dates.md) | _voir PR_ |
| 2026-11-09 | [Documenter la configuration de l'app Meta](./changelog/2026-11-09-documentation-configuration-meta.md) | _voir PR_ |
| 2026-11-10 | [Supprimer le bootstrap et le renouvellement historiques du jeton Facebook](./changelog/2026-11-10-suppression-bootstrap-facebook.md) | _voir PR_ |
| 2026-11-10 | [Relayer l'erreur de Facebook au retour de la connexion](./changelog/2026-11-10-erreur-retour-facebook.md) | _voir PR_ |
| 2026-11-10 | [Connexion de la Page Facebook en préproduction : ce qu'il fallait côté Meta](./changelog/2026-11-10-connexion-facebook-preprod.md) | _voir PR_ |
| 2026-11-10 | [Campagnes : fondations back (modifier, annuler, archiver, statut à jour)](./changelog/2026-11-10-campagnes-fondations-back.md) | _voir PR_ |
| 2026-11-10 | [Campagnes : modifier, clôturer, annuler et supprimer depuis la page](./changelog/2026-11-10-campagnes-actions-front.md) | _voir PR_ |
| 2026-11-10 | [Campagnes : suivre et piloter la planification de ses publications](./changelog/2026-11-10-campagnes-planification.md) | _voir PR_ |
| 2026-11-10 | [Campagnes : le calendrier de la campagne](./changelog/2026-11-10-campagnes-calendrier.md) | _voir PR_ |
| 2026-11-10 | [Annuler ou clôturer une campagne déprogramme ses diffusions](./changelog/2026-11-10-campagnes-annulation-diffusions.md) | _voir PR_ |
| 2026-11-14 | [Notifications Discord : programme du jour et échecs de diffusion](./changelog/2026-11-14-notifications-discord.md) | _voir PR_ |
| 2026-11-17 | [Carte publication : refonte de la hiérarchie des actions](./changelog/2026-11-17-carte-publication.md) | _voir PR_ |
| 2026-11-17 | [Carte publication : un bouton « Supprimer » à la place du menu « … »](./changelog/2026-11-17-carte-bouton-supprimer.md) | _voir PR_ |
| 2026-11-17 | [Diffusions retenues par une suspension : « En attente », déplaçables et annulables](./changelog/2026-11-17-diffusions-retenues.md) | _voir PR_ |
| 2026-11-17 | [Grille des publications : jusqu'à 5 cartes par ligne](./changelog/2026-11-17-grille-5-colonnes.md) | _voir PR_ |
| 2026-11-17 | [Export XLSX d'une publication au format EventProxy](./changelog/2026-11-17-export-xlsx-eventproxy.md) | _voir PR_ |
| 2026-11-17 | [Programmation par fréquence : le back (séries, RRULE, job quotidien)](./changelog/2026-11-17-frequence-back.md) | _voir PR_ |
| 2026-11-17 | [Programmation par fréquence : la modale « Répéter » et les séries au calendrier](./changelog/2026-11-17-frequence-front.md) | _voir PR_ |
| 2026-11-18 | [Workflow de déploiement de la production](./changelog/2026-11-18-workflow-deploiement-prod.md) | _voir PR_ |
| 2026-11-18 | [Durcissement pour l'exposition publique de la prod, limites mémoire de la préprod](./changelog/2026-11-18-durcissement-exposition-publique.md) | _voir PR_ |
| 2026-11-21 | [Préprod déplacée sur `preprod.agorapilot.fr`](./changelog/2026-11-21-preprod-agorapilot-fr.md) | _voir PR_ |
| 2026-11-21 | [Images de prod allégées et épinglées par digest, Docker CI](./changelog/2026-11-21-images-prod-legeres.md) | _voir PR_ |
| 2026-11-28 | [Front responsive, utilisable au téléphone](./changelog/2026-11-28-front-responsive-mobile.md) | _voir PR_ |
| 2026-12-03 | [Permission `business_management` pour les Pages d'un portefeuille Business](./changelog/2026-12-03-facebook-business-management.md) | _voir PR_ |
| 2026-12-03 | [Notes de version générées par GitHub, rubriques à emojis](./changelog/2026-12-03-notes-de-version.md) | _voir PR_ |
| 2026-12-03 | [Dependabot vers `develop`, protections de `main` et des tags de version](./changelog/2026-12-03-dependabot-develop-protections.md) | _voir PR_ |
| 2026-12-03 | [Étiquetage des PR : `pull_request` au lieu de `pull_request_target`](./changelog/2026-12-03-pr-labels-pull-request.md) | _voir PR_ |
| 2026-12-03 | [Mise en production de la v1.0.0, domaine dans les notes de version](./changelog/2026-12-03-mise-en-prod-v1.md) | _voir PR_ |
| 2026-12-03 | [Politique de confidentialité pour l'app Meta](./changelog/2026-12-03-politique-confidentialite.md) | _voir PR_ |
| 2026-12-03 | [Un ruleset par branche : `main` sans exigence de branche à jour](./changelog/2026-12-03-ruleset-main.md) | _voir PR_ |
| 2026-12-03 | [Mise en production au tag, sans approbation](./changelog/2026-12-03-deploiement-sans-approbation.md) | _voir PR_ |
| 2026-12-11 | [Notifications Discord branchées sur la production](./changelog/2026-12-11-notifications-discord-prod.md) | _voir PR_ |
| 2026-12-11 | [Passage en Live de l'app Meta de production](./changelog/2026-12-11-app-meta-live.md) | _voir PR_ |
| 2026-12-11 | [Montée du front d'Angular 20 à Angular 22](./changelog/2026-12-11-angular-22.md) | _voir PR_ |
| 2026-12-11 | [Annonce des déploiements en production sur Discord](./changelog/2026-12-11-annonce-deploiements-discord.md) | _voir PR_ |
| 2026-12-11 | [Carte d'annonce des déploiements plus lisible](./changelog/2026-12-11-carte-deploiement-lisible.md) | _voir PR_ |
| 2026-12-11 | [Feuille de route remise à jour après la v1.0.2](./changelog/2026-12-11-feuille-de-route-a-jour.md) | _voir PR_ |
| 2026-12-11 | [Scan Trivy bloquant avant la production](./changelog/2026-12-11-trivy-bloquant.md) | _voir PR_ |
| 2026-12-11 | [Tableau de bord cliquable vers le calendrier](./changelog/2026-12-11-tableau-de-bord-cliquable.md) | _voir PR_ |
| 2026-12-11 | [Reprendre une diffusion en échec par glisser-déposer](./changelog/2026-12-11-glisser-diffusion-echec.md) | _voir PR_ |
| 2026-12-12 | [Utilisateur du back à UID/GID fixes](./changelog/2026-12-12-uid-back-fixe.md) | _voir PR_ |
| 2026-12-14 | [Dependabot mensuel, sans montées majeures front et back](./changelog/2026-12-14-dependabot-mensuel.md) | _voir PR_ |
| 2026-12-17 | [Points bloquants du jalon v1.0 cochés](./changelog/2026-12-17-bloquants-v1-coches.md) | _voir PR_ |
| 2026-12-17 | [Sonde de disponibilité externe](./changelog/2026-12-17-sonde-disponibilite.md) | _voir PR_ |
| 2026-12-17 | [`.env.example` pour le développement local](./changelog/2026-12-17-env-example-local.md) | _voir PR_ |
| 2026-12-17 | [Prévenir au-delà de 10 photos par publication](./changelog/2026-12-17-limite-10-photos.md) | _voir PR_ |
| 2026-12-17 | [Écart de 30 min autour des diffusions à heure fixe](./changelog/2026-12-17-ecart-diffusions-epinglees.md) | _voir PR_ |
| 2026-12-17 | [Sonde : panne confirmée sur 2 passages](./changelog/2026-12-17-sonde-deux-passages.md) | _voir PR_ |
| 2026-12-26 | [Événements : table, API et droits](./changelog/2026-12-26-evenements-back.md) | _voir PR_ |
| 2026-12-26 | [Page « Événements »](./changelog/2026-12-26-page-evenements.md) | _voir PR_ |
| 2026-12-26 | [Événements annoncés par les publications](./changelog/2026-12-26-evenements-publications.md) | _voir PR_ |
