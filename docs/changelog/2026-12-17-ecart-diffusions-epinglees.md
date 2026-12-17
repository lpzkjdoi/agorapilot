# 2026-12-17 — Écart de 30 minutes autour des diffusions à heure fixe

## Contexte

Les diffusions sans heure (« heure automatique ») sont réparties de façon
régulière dans la fenêtre de publication du jour (15:00–22:00 par défaut). La
répartition ignorait les diffusions qui ne bougent pas : heures fixes,
diffusions déjà publiées, diffusions imminentes. Une automatique pouvait ainsi
partir à 17:25 à côté d'une heure fixe à 17:30, ou à la même heure qu'une
diffusion déjà publiée ce jour-là. Écart retenu avec Maxime : 30 minutes,
réglable.

## Changements

- `SlotPlanner.plan(start, end, count, fixed, gap)` :
  - retire de la fenêtre une marge de `gap` de part et d'autre de chaque
    horaire fixe ;
  - répartit dans le temps qui reste, comme si les morceaux libres étaient mis
    bout à bout. Par exemple, une heure fixe à 17:00 laisse libres
    15:00–16:30 et 17:30–22:00 ;
  - les bords des morceaux sont ramenés aux 5 minutes, pour qu'un créneau
    arrondi ne retombe jamais dans une marge ;
  - **repli** : si les marges ne laissent aucun temps libre, la répartition se
    fait sur toute la fenêtre, comme avant. Mieux vaut deux posts rapprochés
    qu'une diffusion qu'on ne sait pas placer.
  - L'ancienne méthode, sans horaire fixe ou avec une marge nulle, donne
    exactement les mêmes créneaux qu'avant.
- `PublicationOccurrenceService.redistribute` : les horaires fixes sont les
  diffusions Facebook du jour qui ne sont pas réparties (heure fixe, publiées
  ou imminentes). Une diffusion **en échec** ne compte pas : elle ne partira
  pas à son heure.
- Réglage `agorapilot.scheduling.pinned-gap` (`PUBLICATION_PINNED_GAP`, défaut
  `PT30M`) :
  - transmis par les compose de préproduction et de production, et documenté
    dans les deux `.env` d'exemple ;
  - affiché par `GET /admin/scheduler/status` (`pinnedGap`) ;
  - une marge négative arrête le démarrage.

À la prochaine répartition d'un jour (ajout, déplacement, annulation), les
diffusions automatiques déjà programmées ce jour-là peuvent bouger, même loin
d'une heure fixe, puisque le temps libre à partager a changé.

## Vérification

- `SlotPlannerTest` : 12 nouveaux tests. Ils couvrent :
  - le cas de la feuille de route (17:30 fixe) ;
  - une marge respectée au bord exact ;
  - le partage entre morceaux libres ;
  - plusieurs heures fixes données dans le désordre ;
  - une heure fixe hors fenêtre ;
  - une minute non ronde (17:32), de 1 à 20 diffusions ;
  - le repli quand il n'y a plus de place ;
  - 40 diffusions ;
  - aucun changement sans heure fixe ou avec une marge nulle.
- `OccurrenceSlotsPersistenceTest` (Spring et H2, configuration réelle) :
  - 4 attentes mises à jour, avec leur calcul en commentaire. Par exemple, une
    automatique ne tombe plus à 18:30 à côté d'une diffusion publiée à 18:30,
    mais à 18:00 ;
  - nouveau cas : une diffusion en échec n'impose pas de marge ;
  - valeur par défaut lue : 30 minutes.
- `SchedulingPropertiesTest` (nouveau) et `SchedulerAdminControllerTest`
  (champ `pinnedGap`).
- `mvn -B verify` : 731 tests verts.
