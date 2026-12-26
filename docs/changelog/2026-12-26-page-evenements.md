# 2026-12-26 — Page « Événements »

## Contexte

Deuxième étape de l'entité « Événement »
(cf. [cadrage](../proposals/2026-12-26-entite-evenement.md)), après la
[table et l'API](./2026-12-26-evenements-back.md). La maquette Figma ne prévoit
pas cette page : elle reprend le style des Campagnes.

## Changements

### Page `/evenements` (`events:read`)

- Onglets « À venir » (le prochain d'abord) et « Passés » (le plus récent
  d'abord), recherche par titre ou lieu.
- Avec `events:write` : créer, modifier, dupliquer, annuler, rétablir, supprimer.
  Annuler et supprimer demandent une confirmation.
- Formulaire : une heure de fin sans date vaut pour le jour du début ; une fin
  avant le début est refusée, en rappelant le cas d'une fin après minuit.
- « Dupliquer » propose le même horaire une semaine plus tard.

### Droits

- Migration `V9__droits_evenements.sql` : les comptes existants reçoivent
  `events:read` et `events:write` sur le modèle de leurs droits sur les
  campagnes ; qui administre les comptes reçoit les deux.
- Page « Comptes » : groupe « Événements », et droits ajoutés aux profils
  Lecteur, Rédacteur, Diffuseur et Administrateur.

### Barre de navigation

Avec huit entrées, elle passait sur deux lignes. La version resserrée, sans
icônes, vaut maintenant de 1280 à 1799 px (1535 auparavant), et le pseudo y est
tronqué plus tôt.

## Retour arrière

Une version antérieure à ces droits (v1.0.4 et avant) ne sait pas lire un compte
qui les porte : personne ne pourrait plus se connecter. La marche à suivre est
dans le [runbook](../deploiement-prod.md).

## Vérification

- `npm test`, `ng lint`, `ng build` et `mvn -B verify` verts.
- `EventPermissionsMigrationTest` joue la migration sur une base qui a déjà des
  comptes.
- Dans le navigateur, contre le vrai back (base H2 en mémoire) : création, fin
  après minuit, duplication, annulation, suppression, page « Comptes », largeurs
  de 375, 1280, 1536 et 1800 px.
- Non vérifié : la migration `V9` sur PostgreSQL, jouée au déploiement en
  préproduction.

## Commit

_voir PR_
