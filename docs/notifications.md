# Notifications

Le back prévient l'équipe de ce qui se passe sur les diffusions : programme du
jour chaque matin, échec d'une diffusion. Les messages partent aujourd'hui dans
des salons Discord, par webhook. Le module est fait pour accueillir d'autres
canaux, ou en retirer.

Code : `apps/back/src/main/java/.../notification`.

## Ce qui est notifié

| Type | Quand | Salon (prod / préprod) |
|---|---|---|
| `DAILY_SUMMARY` | Chaque jour à 7h (`NOTIFICATIONS_DAILY_SUMMARY_CRON`, fuseau `TZ`). Les diffusions du jour dans l'ordre, les canaux, les échecs de la veille. Envoyé même s'il n'y a aucune diffusion : son absence signale une panne. | `#programme-du-jour` / `#programme-preprod` |
| `DELIVERY_FAILED` | Une occurrence passe en échec, qu'elle soit planifiée ou lancée par « publier maintenant ». Un message par occurrence, avec le motif de chaque canal en échec. | `#alertes` / `#alertes-preprod` |
| `TEST` | Envoi manuel (voir plus bas). | `#essais-notifications`, partagé |

Chaque message porte le nom de l'environnement (`AgoraPilot · preprod`), dans
le nom de l'expéditeur et dans le pied de la carte.

### Salons

Un seul serveur Discord, lu par Maxime seul (décision du 2026-12-11) :

- catégorie **PRODUCTION** : `#alertes` et `#programme-du-jour`, notifications
  de `#alertes` réglées sur « Tous les messages » ;
- catégorie **PRÉPROD**, en sourdine : `#alertes-preprod` et
  `#programme-preprod` ;
- `#deploiements`, dans **PRODUCTION** : une carte par run « Deploy prod »,
  envoyée par GitHub Actions et non par le back (cf. [runbook de
  production](./deploiement-prod.md#annonce-des-déploiements)) ;
- `#alertes` reçoit aussi les cartes de la **sonde de disponibilité**,
  envoyées par GitHub Actions quand la prod tombe en entier puis revient
  (cf. [plus bas](#sonde-de-disponibilité)) ;
- `#essais-notifications`, hors catégorie, partagé : son webhook est le même
  dans les deux environnements, le nom de l'environnement dans la carte suffit.

Alertes et programme sont séparés pour qu'une alerte de prod ne se noie pas
dans les échecs de préprod, et qu'un programme du jour manquant en prod reste
visible. Si des agents de la mairie devaient lire ces salons, passer la prod
sur un serveur à part.

## Architecture

```
Code métier                              notification/
──────────────                           ───────────────────────────────────────
refreshStatus() ── OccurrenceFailedEvent ─► DeliveryFailureNotifier ─┐
DailySummaryScheduler (cron) ── DailySummaryService ─────────────────┤
NotificationAdminController (/admin) ────────────────────────────────┤
                                                                      ▼
                                   NotificationService ─► NotificationSenderFactory
                                   (routage par type)        ├─ DiscordNotificationSender
                                                             └─ WebhookNotificationSender
```

- **`Notification`** : le modèle neutre, en texte brut (titre, résumé, lignes
  horodatées, champs, lien, gravité). Le code métier ne connaît aucun canal.
- **`NotificationService`** : envoie la notification aux cibles qui suivent son
  type. L'échec d'une cible est journalisé, sans bloquer les autres ni le
  traitement métier. L'URL du webhook est masquée dans les messages d'erreur.
- **`NotificationSenderFactory`** : fournit le sender d'une technologie. Les
  senders sont découverts par injection, comme les publishers.
- **`DiscordNotificationSender`** et **`DiscordEmbedRenderer`** : la carte
  Discord (embed). Couleur selon la gravité, heures en `<t:…>` (affichées dans
  le fuseau du lecteur), texte utilisateur échappé, `allowed_mentions` vide pour
  qu'aucun « @everyone » ne pingue, limites de Discord appliquées. Sur un 429,
  une seule nouvelle tentative.
- **`WebhookNotificationSender`** : le modèle tel quel, en JSON, pour n8n, Home
  Assistant, etc.
- **Échecs** : `PublicationOccurrenceService.refreshStatus` publie
  `OccurrenceFailedEvent` au seul passage en `FAILED`. L'écouteur s'exécute
  après validation de la transaction et sur un autre fil (`@Async`) : un
  Discord lent ne retient pas l'ordonnanceur.

## Configuration

Les cibles sont déclarées dans `application.yaml` (`agorapilot.notifications`).
**Les URL de webhook n'y figurent pas** : elles contiennent le jeton du webhook,
et le dépôt est public. Elles viennent de l'environnement, et une URL vide
désactive la cible. En développement local et dans les tests, rien ne part
donc par défaut.

| Variable | Rôle |
|---|---|
| `NOTIFICATIONS_DISCORD_PROGRAMME_URL` | Webhook de `#programme-du-jour` |
| `NOTIFICATIONS_DISCORD_ALERTES_URL` | Webhook de `#alertes` |
| `NOTIFICATIONS_DISCORD_ESSAIS_URL` | Webhook de `#essais-notifications` |
| `NOTIFICATIONS_ENABLED` | Interrupteur général (`true` par défaut) |
| `NOTIFICATIONS_ENVIRONMENT` | Nom affiché ; par défaut, le profil Spring actif |
| `NOTIFICATIONS_DAILY_SUMMARY_CRON` | Heure du programme du jour (`0 0 7 * * *`) |

Les trois URL sont des **secrets** de l'Environment GitHub `preprod` ou
`production`, recopiés dans le `.env` du VPS à chaque déploiement. Leur trajet,
leur remplacement en cas de fuite et leur vérification sont décrits dans le
runbook : [Notifications Discord](./deploiement-preprod.md#notifications-discord)
(la production suit le même trajet, cf. [son runbook](./deploiement-prod.md#notifications-discord)).

En développement local, rien n'est configuré : pour essayer un salon, exporter
la variable avant `mvn spring-boot:run`, ou l'ajouter au `.env` racine (ignoré
par git) lu par `docker-compose.yaml`.

### Créer un webhook Discord

*Modifier le salon → Intégrations → Webhooks → Nouveau webhook*, puis *Copier
l'URL du webhook*. Le nom et l'avatar choisis dans Discord n'ont pas
d'importance : le back les remplace. Si une URL fuit, supprimez le webhook et
recréez-en un : l'ancienne URL cesse de fonctionner.

## Vérifier

Les endpoints `/admin/notifications/**` exigent le droit `channels:manage`. Ils
ne sont pas exposés par le front : on les appelle depuis le VPS, sur
`127.0.0.1:8080` en préproduction et `127.0.0.1:8081` en production.

| Endpoint | Effet |
|---|---|
| `GET /admin/notifications/targets` | Les cibles, leur type, les événements suivis, et si elles sont configurées (jamais l'URL) |
| `POST /admin/notifications/test` | Une carte de test aux cibles qui suivent `TEST` |
| `POST /admin/notifications/test?target=alertes` | Une carte de test à cette cible seule |
| `POST /admin/notifications/daily-summary` | Le programme du jour, envoyé tout de suite |

Chaque envoi renvoie, par cible, `delivered` et le motif d'un éventuel échec.

## Sonde de disponibilité

Les notifications du back partent de l'application : si la prod tombe en
entier (VPS éteint, Traefik ou conteneur arrêté, certificat expiré), elle ne
peut plus rien dire. Une sonde extérieure s'en charge, depuis GitHub Actions :
[`uptime-probe.yml`](../.github/workflows/uptime-probe.yml), logique dans
[`uptime-probe.mjs`](../.github/scripts/uptime-probe.mjs).

- **Toutes les 5 minutes**, deux contrôles sur `https://agorapilot.fr` :
  le site doit répondre **200**, et `/api/publications` sans session **401**
  (preuve que le back répond et que la sécurité tient, sans compte). Un
  contrôle en échec est refait jusqu'à 3 fois, à 20 s d'écart : un simple
  redéploiement ne déclenche rien.
- **Une panne n'est déclarée qu'après 2 passages ratés d'affilée**, soit
  environ 10 minutes. Un passage raté isolé met la sonde en état « suspect »,
  sans carte, et le passage suivant tranche. Raison : depuis certains runners
  GitHub, le VPS est parfois injoignable alors qu'il répond partout ailleurs.
  Constaté le 2026-12-17 : une fausse alerte au premier lancement, et l'échec
  SSH de la première tentative de déploiement de la v1.0.4. La carte 🔴 date
  la panne de son premier passage raté.
- **Une carte seulement au changement d'état** dans `#alertes` : 🔴 à la panne
  (le détail de chaque contrôle : code HTTP obtenu, `ENOTFOUND`, délai
  dépassé…), puis 🟢 au retour, avec la durée de l'indisponibilité. Rien entre
  les deux.
- L'état passe d'un run à l'autre par le **cache d'Actions**. Il expire après 7 jours sans
  lecture, ce qui n'arrive pas puisqu'il est lu à chaque passage. S'il est
  perdu, l'état « en ligne » est supposé.
- Le run reste **vert même quand la prod tombe** : rouge, il déclencherait un
  mail de GitHub toutes les 5 minutes.

Configuration : secret **`SONDE_DISCORD_URL`** au niveau du dépôt
(*Settings → Secrets and variables → Actions → New repository secret*), avec
l'URL d'un webhook de `#alertes` (en créer un dédié, nommé par exemple
« Sonde », cf. [Créer un webhook Discord](#créer-un-webhook-discord)). Pas dans
l'environnement `production` : un job lié à un environnement y crée un
déploiement, soit un toutes les 5 minutes. Sans le secret, la carte est
seulement écrite dans le journal du run.

Limites, propres à GitHub :

- la planification ne tourne que depuis la branche par défaut, `main` : la
  sonde démarre à la mise en production qui la contient ;
- un passage planifié peut partir avec plusieurs minutes de retard, voire
  sauter quand GitHub est chargé : avec les 2 passages, compter 10 à 20
  minutes avant une alerte ;
- sur un dépôt public, GitHub suspend les workflows planifiés après **60 jours
  sans activité** (aucun commit) ; il prévient par mail, et il suffit de les
  réactiver dans l'onglet *Actions*.

Vérifier à la main : *Actions → Sonde de disponibilité → Run workflow* (sur
`main`). Le résumé du run donne le résultat de chaque contrôle ; une carte ne
part que si l'état change.

## Ajouter un canal ou un événement

- **Canal** (e-mail, Slack…) : une valeur dans `NotificationChannelType`, et un
  `@Component` qui implémente `NotificationSender`. La factory le découvre
  seule. Il ne reste qu'à déclarer une cible avec ce `type`.
- **Événement** (canal suspendu, jeton Facebook expiré…) : une valeur dans
  `NotificationType`, une icône dans `DiscordEmbedRenderer.icon`, puis l'appel
  à `NotificationService.notify` là où l'événement se produit, de préférence
  via un événement Spring. Enfin, l'ajouter aux `events` de la cible voulue.
