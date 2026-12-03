# 2026-12-03 — Mise en production de la v1.0.0, domaine dans les notes de version

## Contexte

Premier passage complet du cycle de publication : PR #94 (`develop` → `main`),
tag `v1.0.0` sur `4d9d24b`, run « Deploy prod »
[47136777615](https://github.com/lpzkjdoi/agorapilot/actions/runs/47136777615),
approuvé par Maxime. Tous les jobs ont réussi, mais la Release créée commençait
par « 🚀 Version 1.0.0 en production sur https://. » : sans domaine.

Cause : `PROD_HOST` est une variable de l'environnement GitHub `production`.
Seuls les jobs rattachés à cet environnement la lisent ; le job « Publier la
Release » ne l'est pas, et ne doit pas l'être (il redemanderait une
approbation).

## Changements

- `deploy-prod.yml` : le job `deploy` expose le domaine en sortie (`host`) ; le
  job `release` le lit par `needs.deploy.outputs.host` et échoue clairement
  s'il est vide.
- Release v1.0.0 rectifiée à la main (`gh release edit`) : première ligne avec
  `https://agorapilot.fr`, le reste des notes inchangé (77 lignes).

## Vérification de la mise en production

Depuis l'extérieur :

- `https://agorapilot.fr` : 200, certificat Let's Encrypt valable jusqu'au
  2027-03-03 ; `https://www.agorapilot.fr` : 301 vers l'apex.
- `/api/publications` sans session : 401.
- En-têtes `Content-Security-Policy` et `Strict-Transport-Security` présents,
  pas de `X-Robots-Tag`.
- `/v3/api-docs` et `/swagger-ui/` renvoient la page du front (HTML), pas la
  documentation de l'API : Swagger n'est pas exposé.

Sur le VPS (`/opt/agorapilot/prod`) :

- `back`, `db` et `front` `healthy`, images `prod-1.0.0` et
  `postgres:16.16-alpine3.24` ; `actuator/health` : `UP`.
- Mémoire : back 306 Mo / 768, base 56 Mo / 256, front 6 Mo / 64. La préprod
  tourne à côté.

Le correctif du workflow ne sera éprouvé qu'à la prochaine version.

Reste côté Maxime : changer le mot de passe provisoire du compte `agoradmin`,
puis connecter la Page « Ville de La Buisse » depuis « Canal Facebook ».

## Commit

Voir la PR `claude/release-domaine`.
