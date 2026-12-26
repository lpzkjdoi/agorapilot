# AgoraPilot

AgoraPilot est un outil de planification et de publication automatisée de contenus, pensé pour une organisation qui souhaite préparer ses publications à l'avance et les diffuser à date fixe sur plusieurs canaux.

## Objectif du projet

- Centraliser la création de contenus (**Publications**), éventuellement regroupés en **Campagnes** limitées dans le temps.
- Planifier une ou plusieurs diffusions (**Occurrences**) pour chaque publication.
- Diffuser chaque occurrence sur un ou plusieurs canaux (**Livraisons**) :
  - **Facebook** (Page), via l'API Graph de Meta
  - **Intramuros** (canal de communication interne — à venir)
- Offrir un tableau de bord donnant une vue d'ensemble des publications à venir et de leur statut de diffusion.

## Stack technique

### Backend — `apps/back`
- Java 21 / Spring Boot 4.0.3 (Maven)
- Spring Data JPA (Hibernate), schéma porté par des migrations Flyway
- Spring Security, Spring Validation, Spring WebMVC
- PostgreSQL (driver JDBC) + H2 pour les tests
- Lombok
- springdoc-openapi (Swagger UI)

### Frontend — `apps/front`
- Angular 22 (composants standalone, signals, détection de changements OnPush par défaut)
- TypeScript 6.0 (mode strict)
- Tailwind CSS 4
- RxJS
- Vitest (jsdom) pour les tests

### Infrastructure
- PostgreSQL 16 via Docker Compose
- CI GitHub Actions (tests backend uniquement pour l'instant)

## Structure du projet

```
apps/
├── back/   # API REST Spring Boot
│   └── src/main/java/fr/maximechazard/agorapilot/back/
│       ├── campaign/     # Campagnes
│       ├── publication/  # Publications, occurrences, livraisons
│       ├── publisher/    # Abstraction de diffusion + intégration Facebook
│       └── config/       # Sécurité, CORS, JPA, gestion des erreurs
└── front/  # SPA Angular
    └── src/app/
        ├── core/layout/       # Coquille applicative (sidebar, ...)
        └── features/
            ├── dashboard/     # Tableau de bord
            ├── occurrences/   # Occurrences planifiées
            └── publications/  # Création de publications
```

## Démarrage rapide

### Backend + base de données
```bash
cp .env.example .env
docker compose up
```
Démarre PostgreSQL et l'API Spring Boot (port 8080). Le fichier `.env` est obligatoire : [`.env.example`](.env.example) le documente variable par variable. Il crée au premier démarrage un compte administrateur `admin` (mot de passe provisoire `changez-moi-en-local`, à changer à la première connexion) ; Facebook et Discord restent facultatifs.

### Frontend
```bash
cd apps/front
npm install
npm start
```
Démarre l'application Angular sur http://localhost:4200 (l'API est attendue sur http://localhost:8080/api).

## Todo / Roadmap

### Jalon v1.0 — mise en production

État des lieux du 2026-10-27 (cf. [changelog](docs/changelog/2026-10-27-jalon-v1.md)). Le fonctionnel couvre l'usage
quotidien ; ce qui manque relève surtout de l'exploitation : faire tourner une prod, être prévenu quand elle casse, et
ne rien perdre.

#### Bloquant

- [x] **Workflow de déploiement prod** (2026-11-18, cf. [runbook](docs/deploiement-prod.md) et [changelog](docs/changelog/2026-11-18-workflow-deploiement-prod.md)) : `deploy-prod.yml` sur tag `vX.Y.Z` contenu dans `main`, retour arrière par relance manuelle sans rebuild, `docker-compose.prod.yaml` séparé de la préprod avec limites mémoire. Exécuté pour la v1.0.0 et la v1.0.1 (2026-12-03) puis la v1.0.2 (2026-12-11) ; depuis le 2026-12-03, le tag suffit, sans approbation, et chaque déploiement est annoncé dans `#deploiements` sur Discord
- [x] **Domaine `agorapilot.fr`** (choisi le 2026-11-18, acheté chez Hostinger le 2026-11-21) : enregistrements A `agorapilot.fr`, `www` et `preprod` vers le VPS, TTL 300, sans AAAA (faits le 2026-11-21). **Préprod déplacée sur `preprod.agorapilot.fr` le 2026-11-21** (cf. [changelog](docs/changelog/2026-11-21-preprod-agorapilot-fr.md)) ; l'ancien nom `preprod.chariotte-manager.fr` ne répond plus, sans redirection. **Prod en ligne sur `agorapilot.fr` depuis le 2026-12-03**, `www.agorapilot.fr` redirigé (301) vers l'apex (cf. [changelog](docs/changelog/2026-12-03-mise-en-prod-v1.md))
- [x] **Environnement de production** (en service depuis le 2026-12-03 avec la v1.0.0, v1.0.2 depuis le 2026-12-11) : compose et `.env` dédiés (faits le 2026-11-18, avec les limites mémoire de la prod : `docker-compose.prod.yaml`, `.env.prod.example`), DNS, certificat Let's Encrypt. Contrairement à la préprod, la prod est **ouverte sur Internet** (pas de filtre VPN) — machine : **le VPS actuel** (1 vCPU, 3,9 Go, partagé avec la préprod et les autres stacks), choisi le 2026-11-18 — d'où des limites mémoire à poser sur chaque conteneur (posées en prod et en préprod le 2026-11-18 : sans elles, la JVM, en `MaxRAMPercentage=75`, se calerait sur la RAM de l'hôte entier) et un stack prod distinct de la préprod (dossier, réseau interne, volumes, routeurs Traefik)
- [x] ~~**Supprimer le contrôle d'accès par VPN WireGuard de la préprod**~~ — **abandonné le 2026-11-18** : la préprod reste derrière le VPN, seule la prod est ouverte sur Internet. Ont été gardés : les limites mémoire de la préprod et les protections de la prod, que la préprod porte aussi (cf. [changelog](docs/changelog/2026-11-18-durcissement-exposition-publique.md))
- [x] **Prérequis prod de `gitflow.md`** : ~~`nginx.prod.conf` sans le proxy Swagger~~ et ~~tags d'image porteurs de l'environnement (`preprod-<sha>` / `prod-<version>`)~~ faits le 2026-11-18 ; ~~images de base épinglées par digest~~ fait le 2026-11-21, avec des images allégées (JRE jlink sur Alpine, nginx `slim`, Postgres Alpine en ICU `fr-FR`) et un nouveau contrôle Docker CI (cf. [changelog](docs/changelog/2026-11-21-images-prod-legeres.md))
- [x] **Sauvegardes** automatiques et hors du VPS des deux volumes non reconstructibles (`db-data` **et** `media-data`), avec rétention, et une restauration testée au moins une fois — **mis de côté le 2026-11-17** à la demande de Maxime, puis **coché le 2026-12-17** sur décision de Maxime (fait ou jugé non bloquant)
- [x] **Connexion du canal Facebook depuis l’interface** : remplace le bootstrap à la main (Graph Explorer + `curl` sur la boucle locale du VPS) et le renouvellement actuel, qui ne se déclenche jamais (jeton de Page permanent) et dont le chemin de secours repose sur un jeton utilisateur expiré au bout d'environ 60 jours :
  - [x] page « Canal Facebook » (`channels:manage`) : état du jeton (valide, permissions, connecté par qui et quand, dernier contrôle) et bouton « Connecter / Reconnecter avec Facebook » via le flux OAuth de Facebook Login — attention, le cookie de session est en `SameSite=strict` et ne revient pas au callback depuis facebook.com : `state` à usage unique stocké côté serveur
  - [x] contrôle quotidien `debug_token` du jeton de Page (`is_valid`, `pages_manage_posts`, `data_access_expires_at`), résultat conservé en base : un jeton invalidé (mot de passe changé, rôle sur la Page perdu, autorisation retirée) suspend le canal **avant** qu'une diffusion n'échoue
  - [x] levée automatique de la suspension après une connexion réussie
  - [x] valider la connexion en préproduction (2026-11-10 : Page connectée et jeton valide, après ajout du domaine, de la plateforme Site web et de l'URI de redirection dans l'app Meta, cf. [`configuration-meta.md`](docs/configuration-meta.md))
  - [x] suppression du jeton utilisateur stocké, de `renewIfNeeded()` et de `POST /admin/facebook/bootstrap` ; expiration nullable (permanent) au lieu de la fausse valeur à dix ans (2026-11-10, cf. [changelog](docs/changelog/2026-11-10-suppression-bootstrap-facebook.md))
  - [x] option : champ pour saisir un jeton de **System User** du Business Manager Meta, qui ne dépend d'aucun compte personnel — **coché le 2026-12-17** sur décision de Maxime (fait ou jugé non bloquant)
- [x] **App Meta dédiée à la production, en mode Live sur la vraie Page** (app séparée choisie le 2026-11-18) : la préprod garde son app en mode développement et sa Page de test, et ne peut donc pas publier sur la vraie Page. L'app prod déclare `agorapilot.fr` (domaine, plateforme Site web, URI `https://agorapilot.fr/api/channels/facebook/callback`) ; ses `FACEBOOK_CLIENT_ID` / `FACEBOOK_CLIENT_SECRET` / `FACEBOOK_PAGE_ID` vont dans l'environnement GitHub `production`, saisis par Maxime. **App créée le 2026-12-03** (« LA BUISSE - prod »), identifiants et Page « Ville de La Buisse » saisis dans l'environnement `production` ; la Page appartenant à un portefeuille Business, AgoraPilot demande aussi `business_management` (cf. [changelog](docs/changelog/2026-12-03-facebook-business-management.md)). **Passée en Live le 2026-12-03**, sans App Review : politique de confidentialité et catégorie suffisaient, URL des instructions de suppression laissée vide car refusée par Meta ; Page connectée, accès aux données jusqu'au 2027-03-03 (cf. [`configuration-meta.md`](docs/configuration-meta.md#6-mode-live-avant-la-production) et [changelog](docs/changelog/2026-12-11-app-meta-live.md)). Visibilité d'une publication depuis un compte sans rôle dans l'app : **coché le 2026-12-17** sur décision de Maxime (fait ou jugé non bloquant)
- [x] **Valider la diffusion avec images** sur la page de préproduction (une, puis trois photos) — **coché le 2026-12-17** sur décision de Maxime (fait ou jugé non bloquant)

#### Fortement recommandé

- [ ] **Alerte hors de l'application** : une suspension ou une diffusion en échec ne se voit qu'en ouvrant AgoraPilot — prévenir par mail les comptes `channels:manage` (adresse e-mail sur les comptes, serveur d'envoi) ; la sonde de disponibilité externe, elle, est en place (2026-12-17)
- [x] **Sonde de disponibilité externe** (2026-12-17, cf. [`notifications.md`](docs/notifications.md#sonde-de-disponibilité) et [changelog](docs/changelog/2026-12-17-sonde-disponibilite.md)) : si la prod tombe en entier, rien ne prévient, car les notifications Discord partent de l'application elle-même. Workflow GitHub planifié toutes les 5 min, qui interroge `https://agorapilot.fr` (200 attendu) et l'API (`/api/publications` sans session : 401 attendu, preuve que le back répond), et poste dans `#alertes` à la panne puis au retour à la normale ; secret `SONDE_DISCORD_URL` à renseigner
- [x] **Brancher les notifications Discord sur la production** (2026-12-11) : salons dédiés à la prod (`#alertes`, `#programme-du-jour`) dans une catégorie PRODUCTION, salon d'essais partagé avec la préprod ; cartes de test reçues après redéploiement de la v1.0.1 (cf. [`notifications.md`](docs/notifications.md#salons) et [changelog](docs/changelog/2026-12-11-notifications-discord-prod.md))
- [x] **Diffusions retenues par une suspension** (2026-11-17) : passée leur heure, elles sont signalées « En attente » dans le calendrier et peuvent être déplacées ou annulées (cf. [changelog](docs/changelog/2026-11-17-diffusions-retenues.md))
- [x] **Durcissement pour une exposition publique** : ~~limitation des échecs de connexion par IP~~ (20 en 15 min → 429) et ~~en-têtes de sécurité nginx (CSP, HSTS…)~~ faits le 2026-11-18 ; ~~scan Trivy bloquant~~ fait le 2026-12-11, avant la prod et dans Docker CI, exceptions dans `.trivyignore` (cf. [runbook](docs/deploiement-prod.md#scan-trivy) et [changelog](docs/changelog/2026-12-11-trivy-bloquant.md))
- [ ] **Logs** : rotation en place (constaté le 2026-11-18 : `json-file` 10 Mo × 3 pour tout le démon Docker du VPS) ; reste la centralisation, idéalement
- [ ] **Mot de passe oublié** : aujourd'hui seul un administrateur débloque un compte (mot de passe provisoire) — à trancher selon la taille de l'équipe
- [x] **Protection des branches** `main` et `develop` côté GitHub (constaté le 2026-11-18 : ruleset actif, PR obligatoire, « All checks green » exigé, ni suppression ni force-push)
- [ ] **Runbook de production** : premier démarrage, déploiement et retour au tag précédent écrits le 2026-11-18 ([`deploiement-prod.md`](docs/deploiement-prod.md)) ; reste la restauration d'une sauvegarde
- [ ] **Mentions légales / RGPD**, selon les utilisateurs de l'outil — politique de confidentialité de l'app Facebook publiée le 2026-12-03 (`/confidentialite.html`, exigée par Meta pour le mode Live) ; restent les mentions légales et ce qui concerne les comptes des agents

### Après la v1.0

- [x] **Programmation par fréquence** (chaque lundi, tous les mois, tous les 3 mois…), calquée sur la répétition des Rappels iOS/macOS, faite le 2026-11-17 (cf. changelogs [back](docs/changelog/2026-11-17-frequence-back.md) et [front](docs/changelog/2026-11-17-frequence-front.md)). Reste : une alerte quand une publication répétée repasse en brouillon. Choix retenus :
  - préréglages (chaque jour, jours ouvrés, week-ends, chaque semaine, toutes les 2 semaines, chaque mois, tous les 3 mois, tous les 6 mois, chaque année) et « Personnaliser » : fréquence, « tous les N », jours de la semaine, jours du mois (grille 1–31 ou « le premier / … / dernier lundi »), mois de l'année ; pas de répétition horaire
  - règle stockée au format RFC 5545 (RRULE, celui d'`EKRecurrenceRule`) ; **un jour 29–31 absent du mois tombe le dernier jour du mois** (et non sauté comme le prévoit la norme)
  - fin de la répétition : jamais, à une date (par défaut la fin de la campagne) **ou** après N diffusions
  - diffusions créées à l'avance par un job quotidien, sur un horizon **en jours et en nombre** de diffusions (les deux configurables) ; chaque diffusion garde le lien vers sa série et sa date d'origine, pour qu'une diffusion déplacée ou annulée à la main ne soit pas recréée
  - à prévoir : arrêter la série quand la publication est supprimée ou la campagne clôturée, et la suspendre (avec alerte) quand la publication repasse en brouillon
- [x] Campagnes : boutons « Clôturer », « Annuler la campagne », « Modifier » et « Supprimer » (archivage) sur la page d'une campagne, faits le 2026-11-10 (cf. [changelog](docs/changelog/2026-11-10-campagnes-actions-front.md))
- [x] Créneaux de diffusion : imposer un écart minimal entre une diffusion à heure fixe (épinglée) et les diffusions réparties automatiquement — fait le 2026-12-17 : 30 min par défaut (`PUBLICATION_PINNED_GAP`), autour des heures fixes comme des diffusions déjà publiées ou imminentes (cf. [changelog](docs/changelog/2026-12-17-ecart-diffusions-epinglees.md))
- [x] Reprendre par glisser-déposer une diffusion en échec vers un autre jour du calendrier, fait le 2026-12-11 : le dépôt ouvre la fenêtre de reprise sur ce jour, avec sa mise en garde contre une double publication (cf. [changelog](docs/changelog/2026-12-11-glisser-diffusion-echec.md))
- [x] Tableau de bord : KPI « Diffusions en échec » cliquable, vers le calendrier filtré sur les échecs (`?filtre=echecs`, liste des jours concernés tous mois confondus), et jours de « Cette semaine » cliquables, vers ce jour dans le calendrier (`?jour=`), faits le 2026-12-11 (cf. [changelog](docs/changelog/2026-12-11-tableau-de-bord-cliquable.md))
- [ ] Restaurer une publication supprimée qui a été archivée pour son historique (aucune interface aujourd'hui)
- [ ] Journal de sécurité : filtres (type, compte, période) et pagination — la page Comptes n'en montre que les 50 derniers événements
- [x] Médiathèque : prévenir avant l'envoi quand plus de 10 photos sont rattachées (plafond de l'API Graph ; l'excédent est écarté à la diffusion) — fait le 2026-12-17 : avertissement non bloquant dans le choix des visuels, qui nomme les photos en trop (cf. [changelog](docs/changelog/2026-12-17-limite-10-photos.md))
- [ ] Implémentation du canal Intramuros (pour l'instant seulement une valeur d'enum et des tokens de design)
- [ ] Appliquer Prettier au code front et le vérifier en CI (installé, scripts `format` / `format:check` présents, mais 136 fichiers non conformes)
- [x] Fournir un `.env.example` pour le développement local, avec `AGORAPILOT_ADMIN_USERNAME` / `AGORAPILOT_ADMIN_PASSWORD` : sans eux, une base locale vide n'a aucun compte (2026-12-17, cf. [changelog](docs/changelog/2026-12-17-env-example-local.md))
- [ ] Fonctionnalités IA (génération de posts, campagnes, résumés, traitement des mails) — voir [la proposition](docs/proposals/2026-09-24-ai-features-and-email-intake.md) ; **périmètre à réfléchir ensemble** avant toute mise en œuvre :
  - [x] **Entité « Événement »** (cadrée le 2026-12-26, cf. [cadrage](docs/proposals/2026-12-26-entite-evenement.md)) : ce qui a lieu (concert, marché, cérémonie…), avec sa date et son lieu, relié aux publications qui l'annoncent, sans lien avec les campagnes. Préalable aux fonctionnalités IA ci-dessous
    - [x] table, API et droits (2026-12-26, cf. [changelog](docs/changelog/2026-12-26-evenements-back.md))
    - [x] page « Événements », et attribution des droits `events:*` aux comptes existants avec la page « Comptes » (2026-12-26, cf. [changelog](docs/changelog/2026-12-26-page-evenements.md))
    - [x] lien avec les publications : sélecteur et avertissements (2026-12-26, cf. [changelog](docs/changelog/2026-12-26-evenements-publications.md))
  - [ ] **Résumé du week-end** : au clic d'un bouton, générer à partir d'un modèle (template) un résumé des actions et événements du week-end — nécessite l'entité Événement
  - [ ] **Aide à la rédaction** : générer, résumer ou reformuler le texte d'une publication, à la création comme à la modification
  - [ ] **Traitement des mails reçus** : à la réception d'un mail, lire le texte et récupérer les affiches pour préparer en brouillon une publication et/ou une campagne dédiée (cf. la proposition : mail traité comme une entrée non fiable, visuels traités par le backend, rien ne part sans validation)
- [x] **Export XLSX d'une publication** au format d'import EventProxy (2026-11-17, cf. [changelog](docs/changelog/2026-11-17-export-xlsx-eventproxy.md)) : titre, description et ville ; dates, catégorie, image, liens et adresse restent à compléter dans l'outil
- [x] **Carte publication** : remplacer le bouton « … » par un bouton « Supprimer » (2026-11-17, cf. [changelog](docs/changelog/2026-11-17-carte-bouton-supprimer.md))
- [ ] **Application responsive** : toutes les pages utilisables sur tablette et mobile
- [x] **Grille des publications plus dense** : jusqu'à 5 cartes par ligne en plein écran (2026-11-17, cf. [changelog](docs/changelog/2026-11-17-grille-5-colonnes.md))
- [ ] **Médiathèque : retrouver ses visuels** — recherche, **à réfléchir ensemble**
- [ ] **Médiathèque : classer les médias dans des dossiers**

### Fait

- [x] **Programmer une publication à plusieurs dates** d'un coup (2026-11-09) : une ligne par date dans la modale, heure automatique ou fixe, tout ou rien
- [x] **Comptes applicatifs et droits** (2026-10-24, cf. [proposition](docs/proposals/2026-10-24-comptes-et-droits.md)) : une personne = un compte, refus par défaut et droits fins `ressource:action` par endpoint, session côté serveur avec CSRF, premier administrateur au démarrage, page « Comptes » (profils, désactivation, mot de passe provisoire), seules les publications vérifiées partent, actions masquées selon les droits, auteurs des publications et diffusions, journal de sécurité et des actions sensibles
- [x] Migrations de base de données versionnées (Flyway) : schéma de départ en `V1`, Hibernate en `validate`, préproduction inscrite d'office en version 1
- [x] CRUD complet des publications : modification (texte, statut) et suppression, qui annule les diffusions programmées et archive une publication déjà diffusée
- [x] Tableau de bord branché sur des données réelles (`GET /api/dashboard`) : campagnes actives, diffusions de la semaine, brouillons, échecs, et les cinq prochaines diffusions
- [x] Suspension du canal Facebook quand le compte est bloqué (codes 368, 190) : plus d'appel tant que la suspension n'est pas levée, bandeau global avec bouton « Reprendre les diffusions »
- [x] Reprise d'une diffusion en échec depuis le calendrier, et motif lisible des refus de Facebook
- [x] Écran de programmation : bouton « Programmer » sur la carte, page Calendrier avec glisser-déposer, modification et annulation d'une diffusion
- [x] Déclenchement automatique des publications à l'heure planifiée (`PublicationOccurrenceScheduler`, balayage chaque minute)
- [x] Médiathèque : stockage sur volume, page dédiée, rattachement des visuels aux publications et diffusion des images sur Facebook (diffusion à valider en préproduction)
- [x] Formulaire de création de publication intégré à la page Publications (modale)
- [x] CI front complète : build, tests et lint ESLint (`front-ci.yml`)
- [x] Couverture de tests back (JUnit) et front (Vitest), exigée pour toute évolution (cf. `CLAUDE.md`)
- [x] Dockerfiles de production pour le backend et le frontend (cf. [`docs/deploiement-preprod.md`](./docs/deploiement-preprod.md))
