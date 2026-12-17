# 2026-12-17 — `.env.example` pour le développement local

## Contexte

`docker compose up` exige un `.env` à la racine (`env_file` du service `back`),
mais aucun fichier ne disait quoi y mettre. Seuls existaient les contrats de la
préproduction et de la production. Surtout, sans `AGORAPILOT_ADMIN_USERNAME` /
`AGORAPILOT_ADMIN_PASSWORD`, une base locale vide démarre sans aucun compte, et
personne ne peut se connecter.

## Changements

- `.env.example` (nouveau), à copier en `.env` :
  - **premier compte** : `admin`, avec le mot de passe provisoire
    `changez-moi-en-local`. Il respecte les règles du back (pseudo de 3 à 32
    caractères `a-z0-9._-`, mot de passe de 12 caractères au moins, différent
    du pseudo) et doit être changé à la première connexion. Sans effet sur une
    base qui a déjà des comptes ;
  - `TZ=Europe/Paris`, comme en préproduction et en production : la fenêtre
    de diffusion et le programme du jour se lisent dans ce fuseau ;
  - Facebook et notifications Discord vides, donc facultatifs, avec la marche
    à suivre pour les essayer. Pour Facebook, l'URI de redirection locale est
    `http://localhost:4200/api/channels/facebook/callback` : le back la
    construit depuis `FRONTEND_URL`, et le proxy d'`npm start` la renvoie au
    back. Pour Discord, seulement `#essais-notifications` ;
  - comment l'exporter pour lancer le back hors Docker
    (`set -a; source .env; set +a`).
- `.gitignore` : exception `!.env.example`. La règle `.env.*` l'aurait ignoré,
  car l'exception existante, `!.env.*.example`, ne couvre que les noms à deux
  points.
- `README.md` : le démarrage rapide commence par `cp .env.example .env` ; ligne
  de la feuille de route cochée.

## Vérification

- `git check-ignore -v` : `.env.example` est retenu par la nouvelle exception,
  `.env` reste ignoré, et `.env.preprod.example` est toujours versionné.
- Fichier chargé avec `set -a; source .env.example; set +a` : toutes les
  variables sont lues, sans erreur de syntaxe.
- Le pseudo et le mot de passe d'exemple passent les règles de `Usernames` et
  de `PasswordPolicy`, relues dans le code.
- Non vérifié : `docker compose up` de bout en bout, faute de Docker sur le
  poste.
