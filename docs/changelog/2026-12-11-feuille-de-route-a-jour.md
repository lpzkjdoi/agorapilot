# 2026-12-11 — Feuille de route remise à jour après la v1.0.2

## Contexte

La prod tourne depuis le 2026-12-03 et la v1.0.2 est en ligne depuis le
2026-12-11, mais la feuille de route du `README.md` laissait encore non cochés
le domaine et l'environnement de production, et décrivait le workflow de
déploiement comme « jamais encore exécuté », avec une approbation supprimée
depuis.

## Changements

- `README.md`, jalon v1.0 :
  - **Workflow de déploiement prod** : exécuté pour les v1.0.0, v1.0.1 et
    v1.0.2 ; tag suffisant sans approbation ; annonce dans `#deploiements` ;
  - **Domaine** coché : prod sur `agorapilot.fr` depuis le 2026-12-03, `www`
    redirigé vers l'apex ;
  - **Environnement de production** coché ;
  - nouvel item **Sonde de disponibilité externe**, retenu pour plus tard :
    workflow GitHub planifié qui interroge le site et l'API et poste dans
    `#alertes`.
- `README.md`, après la v1.0 : ligne des actions sur les campagnes cochée
  (clôture, annulation, modification, archivage), faites le 2026-11-10.

## Vérification

- `https://agorapilot.fr/api/actuator/health` sans session : 401 (d'où le
  choix de `/api/publications`, 401 attendu, comme preuve que le back répond).
- Relecture du rendu Markdown du `README.md`.

## Commit

_voir PR_
