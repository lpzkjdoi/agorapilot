# Entité « Événement »

- **Date** : 2026-12-26
- **Statut** : cadrage validé avec Maxime ; étape 1 (back) faite, étapes 2 et 3 à venir
- **Périmètre** : `apps/back` (table, API, droits), puis `apps/front` (page, sélecteur)

## Pourquoi

Une publication n'a ni titre, ni date, ni lieu propres : tout est dans son texte.
Le [bloc IA](./2026-09-24-ai-features-and-email-intake.md), à commencer par le
résumé du week-end, a besoin de savoir ce qui a lieu, quand et où.

> Un **événement** est ce qui a lieu, une **campagne** la période où l'on en
> parle, une **publication** ce que l'on diffuse.

## Décisions (Maxime, 2026-12-26)

1. **Publications** : une publication peut annoncer plusieurs événements (le
   résumé du week-end), et un événement avoir plusieurs publications.
2. **Campagnes** : aucun lien avec les événements. Il pourra être ajouté plus
   tard.
3. **Répétition** : un bouton « Dupliquer » pour commencer, sans répétition
   automatique.

## L'événement

| Champ | Règle |
|---|---|
| Titre | obligatoire, 255 caractères au plus |
| Début | obligatoire ; une date passée est acceptée |
| Fin | facultative, jamais avant le début |
| Journée entière | les heures sont ignorées ; la fin est le dernier jour, **inclus** |
| Lieu | texte libre, facultatif |
| Description | facultative |
| Annulé | décision, qui peut être levée |

« Passé » se déduit à la lecture : à l'heure de fin, ou à minuit le soir même
sans heure de fin ou pour une journée entière.

« Événement » à l'écran, `LocalEvent` dans le code, où « event » désigne déjà des
notifications internes.

## Droits

| Droit | Autorise |
|---|---|
| `events:read` | Voir les événements |
| `events:write` | Les créer, modifier, dupliquer, annuler et supprimer |

**À faire à l'étape 2 : donner ces droits aux comptes existants.** Un
administrateur ne peut donner que les droits qu'il détient, et personne ne
détient `events:*` sur une base existante : sans migration, ils seraient
impossibles à attribuer. Cette migration doit partir **avec** la mise à jour de
la page « Comptes » (`permissions.ts`, `auth.model.ts`) : la page actuelle ne
connaît pas ces droits et les retirerait, sans le dire, de tout compte qu'elle
modifie.

À savoir pour un retour arrière : une version antérieure ne sait pas lire un
compte qui porte un droit qu'elle ne connaît pas.

## Étapes

1. **Back** (fait) : table, API, droits.
2. **Page « Événements »** : liste à venir / passés, formulaire, page « Comptes »
   et attribution des droits. La maquette n'en prévoit pas, à notre
   connaissance : partir du style de la page Campagnes.
3. **Lien avec les publications** : sélecteur dans le formulaire et
   avertissements, sans rien annuler ni déplacer automatiquement :
   - événement annulé ou déplacé alors que des diffusions sont programmées ;
   - diffusion prévue après l'événement.

Le résumé du week-end s'appuiera ensuite dessus.

## Hors périmètre

Catégories, tarifs, géolocalisation, affichage dans le calendrier, préremplissage
de l'export EventProxy (dates, lieu), répétition automatique, tout appel à l'IA.
