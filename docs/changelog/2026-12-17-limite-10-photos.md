# 2026-12-17 — Prévenir au-delà de 10 photos par publication

## Contexte

Un post Facebook accepte au plus 10 photos (API Graph). À la diffusion, le
back (`PublishableImageFactory`, avec `FacebookClient.MAX_PHOTOS_PER_POST`)
écarte les suivantes. Il le note dans ses logs, mais rien ne le montrait dans
l'interface : qui rattachait 12 photos croyait les publier toutes.

## Changements

Front seulement. Le back écarte déjà l'excédent et n'a pas changé.

- `media.model.ts` : constante `MAX_FACEBOOK_PHOTOS = 10`, à garder alignée
  sur le back.
- Fenêtre « Visuels de la publication » (`media-picker-modal`) :
  - au-delà de la 10e photo, un avertissement nomme les photos qui ne
    partiront pas, au singulier ou au pluriel, et invite à en retirer ou à
    remonter celles à garder ;
  - dans la sélection, chaque photo en trop est marquée « Non diffusée »
    (bordure en pointillés) ;
  - seules les images comptent : les PDF, qui ne partent jamais comme photo,
    ont déjà leur propre avertissement ;
  - le calcul suit l'ordre de la sélection : remonter une photo en trop fait
    sortir la 10e ;
  - l'avertissement ne bloque pas l'enregistrement. Les visuels sont communs
    à tous les canaux, et un futur canal (Intramuros) pourrait accepter plus
    de photos. C'est le même choix que pour les PDF.

## Vérification

- 7 nouveaux tests dans `media-picker-modal.component.spec.ts` : rien à 10
  photos, avertissement à 11, pluriel à 12, PDF non comptés, suivi de l'ordre
  quand on remonte une photo, mise à jour quand on en retire une,
  enregistrement toujours possible.
- `npm test` : 744 tests verts (68 fichiers) ; `npm run lint` sans erreur.
- Non vérifié : le rendu dans un navigateur.
