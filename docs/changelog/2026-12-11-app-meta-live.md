# 2026-12-11 — Passage en Live de l'app Meta de production

## Contexte

L'app Meta « LA BUISSE - prod » est passée en mode Live le 2026-12-03, pendant
la mise en production de la v1.0.1, mais la documentation décrivait encore ce
passage comme à venir, avec des points « à confirmer » (App Review,
vérification de l'entreprise, conditions exigées par Meta).

## Changements

- `docs/configuration-meta.md`, étape 6 réécrite d'après ce qui s'est passé :
  - conditions réellement exigées : URL de la politique de confidentialité et
    catégorie « Communauté et collectivités publiques » ;
  - URL des instructions de suppression laissée vide : Meta refusait
    `/confidentialite.html#suppression`, bien que valide, et ne l'exigeait pas ;
  - pas d'App Review ni de vérification de l'entreprise : accès standard aux
    permissions, suffisant tant que seules des personnes ayant un rôle dans
    l'app connectent la Page ;
  - après le Live : accès aux données jusqu'au 2027-03-03, à renouveler en
    reconnectant la Page ; visibilité depuis un compte sans rôle encore à
    vérifier.
- `README.md` : ligne du jalon v1.0 « App Meta dédiée à la production, en mode
  Live » cochée.

## Vérification

Relecture des faits notés lors de la mise en production du 2026-12-03 ;
permissions citées comparées à celles que demande le back
(`pages_show_list`, `pages_read_engagement`, `pages_manage_posts`,
`business_management`). Documentation seule.

## Commit

_voir PR_
