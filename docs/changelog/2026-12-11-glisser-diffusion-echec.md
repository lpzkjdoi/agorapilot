# 2026-12-11 — Reprendre une diffusion en échec par glisser-déposer

## Contexte

Dans le calendrier, seules les diffusions programmées et modifiables se
glissaient d'un jour à l'autre. Une diffusion en échec se reprenait uniquement
par la bulle du jour, bouton « Reprendre ».

## Changements

- Grille du mois : une diffusion en échec se glisse elle aussi (avec le droit
  `occurrences:schedule`), et se dépose sur aujourd'hui ou un jour à venir.
- Page Calendrier : déposer une diffusion en échec **ouvre la fenêtre de
  reprise sur ce jour**, au lieu de la reprendre aussitôt. Reprendre peut
  publier deux fois quand l'échec est survenu après la mise en ligne : la mise
  en garde reste donc sous les yeux avant de confirmer. L'heure reste
  automatique, sauf si on en saisit une.
- Fenêtre de reprise : nouvelle entrée `date`, le jour proposé ; sans elle,
  aujourd'hui comme avant.
- Texte d'aide du calendrier mis à jour.

## Vérification

- `npm test` : 724 tests verts (grille, fenêtre, page : dépôt puis reprise,
  retour à aujourd'hui quand la reprise passe par la bulle).
- Navigateur, front local et API bouchonnée : diffusion en échec du 9 déposée
  sur le 16, fenêtre ouverte sur le 16 décembre.

## Commit

_voir PR_
