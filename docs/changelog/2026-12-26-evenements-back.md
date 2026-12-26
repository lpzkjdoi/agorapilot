# 2026-12-26 — Événements : table, API et droits

## Contexte

Première étape de l'entité « Événement », préalable aux fonctionnalités IA
(cf. [cadrage](../proposals/2026-12-26-entite-evenement.md)). Côté back
uniquement : aucun écran.

## Changements

- Migration `V8__evenements.sql` : table `local_events`.
- Module `event` et API `/api/events` :

| Méthode | Chemin | Effet | Droit |
|---|---|---|---|
| `GET` | `/api/events` | tous, passés compris, par date de début | `events:read` |
| `GET` | `/api/events/{id}` | un événement | `events:read` |
| `POST` | `/api/events` | crée, `201` | `events:write` |
| `PUT` | `/api/events/{id}` | remplace la fiche, sans toucher à l'annulation | `events:write` |
| `POST` | `/api/events/{id}/duplication` | copie à la date `startsAt`, même durée, `201` | `events:write` |
| `POST` | `/api/events/{id}/cancellation` | annule (`409` si déjà annulé) | `events:write` |
| `DELETE` | `/api/events/{id}/cancellation` | lève l'annulation (`409` si non annulé) | `events:write` |
| `DELETE` | `/api/events/{id}` | archive, `204` | `events:write` |

- Un événement supprimé est archivé : il répond `404` partout, la ligne reste en
  base.
- Droits `events:read` et `events:write`. Seul un premier compte créé sur une
  base vide les reçoit.

## Limites

- **Sur une base existante, aucun compte n'a encore ces droits**, et la page
  « Comptes » ne les affiche pas : l'API y répond `403` à tous. La migration qui
  les attribue viendra avec la mise à jour de cette page (cf. cadrage).
- Sur une base neuve, le premier compte s'affiche « 15 droits » au lieu de
  « Administrateur » sur la page « Comptes », pour la même raison.

## Vérification

- `LocalEventTest` : journée entière, événement passé ou non, copie.
- `LocalEventFlowTest` (HTTP, service, Flyway et H2) : tout le cycle de vie,
  refus des fiches invalides, `404` et `409`.
- `EndpointPermissionsTest` : les 8 nouveaux endpoints.
- `mvn -B verify` : 778 tests verts.
- Non vérifié : la migration sur PostgreSQL, jouée au déploiement en
  préproduction.

## Commit

_voir PR_
