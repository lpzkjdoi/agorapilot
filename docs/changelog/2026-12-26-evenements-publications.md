# 2026-12-26 — Événements annoncés par les publications

## Contexte

Troisième et dernière étape de l'entité « Événement »
(cf. [cadrage](../proposals/2026-12-26-entite-evenement.md)), après la
[page « Événements »](./2026-12-26-page-evenements.md) : dire quels événements
une publication annonce, et prévenir quand une diffusion ne colle plus.

## Changements

### Lien

- Migration `V10__publications_evenements.sql` : table `publication_events`. Les
  liens disparaissent en cascade avec la publication : une version antérieure,
  qui ignore cette table, peut toujours supprimer une publication.
- `POST /api/publications` et `PUT /api/publications/{id}` acceptent `eventIds`,
  facultatif ; absent d'une modification, il laisse les liens en place. Changer
  les événements ne repasse pas une publication vérifiée en brouillon.
- Les publications portent leurs `events`, et les événements
  `scheduledOccurrences`, le nombre de diffusions encore programmées.
- Formulaire de publication : choix parmi les événements à venir, avec
  recherche au-delà de six. Il faut `events:read` pour le voir. Les événements
  choisis apparaissent sur la carte.

### Avertissements

Ils informent, sans rien bloquer, annuler ni déplacer.

- **Programmer, modifier ou reprendre une diffusion** : événement annulé, ou
  terminé à la date choisie ; répétition qui continue après l'événement.
- **Calendrier** : ⚠ sur la diffusion concernée, le motif dans la bulle du jour.
- **Événements** : diffusions encore programmées, avant d'annuler ou de
  supprimer, en changeant la date, et tant que l'événement reste annulé.

## Limites

- Une répétition limitée à un nombre de diffusions n'est pas signalée à la
  saisie ; ses diffusions le sont ensuite dans le calendrier.
- Sans heure de diffusion, rien n'est dit pour le jour même de l'événement.
- « Publier maintenant » n'avertit pas : la carte montre seulement qu'un
  événement est annulé.

## Vérification

- `npm test`, `ng lint`, `ng build` et `mvn -B verify` verts.
- `PublicationEventsFlowTest` couvre le lien et le décompte de bout en bout.
- Dans le navigateur, contre le vrai back (base H2 en mémoire) : choix des
  événements, programmation, annulation, déplacement, calendrier, et formulaire
  à 375 px de large.
- Non vérifié : la migration `V10` sur PostgreSQL, jouée au déploiement en
  préproduction.

## Commit

_voir PR_
