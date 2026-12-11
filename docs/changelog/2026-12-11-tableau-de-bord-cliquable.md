# 2026-12-11 — Tableau de bord cliquable vers le calendrier

## Contexte

Le KPI « Diffusions en échec » affichait un nombre sans mener aux diffusions
concernées, et le chevron des jours de « Cette semaine » ne menait nulle part.

## Changements

Back :

- `GET /api/occurrences/failed` (droit `publications:read`) : toutes les
  diffusions en échec, de la plus récente à la plus ancienne, celles que
  compte le KPI.

Front :

- `app-kpi` : entrées `link` et `queryParams` ; la carte entière devient un
  lien (lien étendu par-dessus la carte, libellé accessible).
- KPI « Diffusions en échec » → `/calendrier?filtre=echecs`.
- Carte d'un jour de « Cette semaine » : un lien vers `/calendrier?jour=AAAA-MM-JJ`
  au lieu d'un bouton inerte.
- Page Calendrier :
  - `?jour=` ouvre le mois et la bulle du jour (valeur invalide ignorée) ;
  - `?filtre=echecs` ne montre que les diffusions en échec, avec un bandeau :
    leur nombre, les jours concernés tous mois confondus (un clic ouvre le jour,
    où « Reprendre » est proposé) et « Tout afficher » qui retire le filtre de
    l'URL. Sans jour demandé, le calendrier s'ouvre sur le mois du dernier
    échec. La liste se met à jour après une reprise.

## Vérification

- Back : `mvn -B verify` vert (tests du contrôleur, du service et de la matrice
  des droits ajoutés).
- Front : `npm test`, 733 tests verts (filtre, ouverture d'un jour, liens).
- Navigateur, front local et API bouchonnée : KPI → calendrier de décembre
  filtré, jours de novembre atteints par le bandeau ; jour de la semaine →
  bulle du jour ouverte.

## Commit

_voir PR_
