# 2026-12-17 — Sonde de disponibilité externe

## Contexte

Les notifications Discord partent du back : si la production tombe en entier
(VPS, Traefik, conteneur, certificat), personne n'est prévenu. Une sonde
extérieure avait été retenue le 2026-12-11 dans la feuille de route.

## Changements

- `.github/workflows/uptime-probe.yml` (« Sonde de disponibilité ») : planifié
  toutes les 5 minutes et lançable à la main. Un seul passage à la fois. L'état
  (en ligne / en panne, depuis quand) est restauré depuis le cache d'Actions,
  puis réenregistré sous une nouvelle clé seulement quand il change.
- `.github/scripts/uptime-probe.mjs` :
  - deux contrôles sur `https://agorapilot.fr` : le site doit répondre 200, et
    `/api/publications` sans session 401 ;
  - un contrôle en échec est refait jusqu'à 3 fois, à 20 s d'écart, avec un
    délai de 10 s par appel et sans suivre les redirections ;
  - une carte Discord seulement au changement d'état : 🔴 à la panne, avec le
    détail de chaque contrôle, puis 🟢 au retour, avec la durée de la panne ;
  - si la carte ne part pas, l'ancien état est gardé, et le passage suivant
    réessaie ;
  - le run reste vert même quand la prod tombe, pour éviter un mail de GitHub
    toutes les 5 minutes.
- `.github/scripts/uptime-probe.test.mjs` : tests de l'évaluation, des
  transitions d'état, des cartes et des nouveaux essais.
- `docs/notifications.md` : nouvelle section « Sonde de disponibilité »
  (fonctionnement, configuration, limites de GitHub).
- `README.md` : sonde cochée dans le jalon v1.0.

Configuration à faire : secret `SONDE_DISCORD_URL` au niveau du dépôt, avec
l'URL d'un webhook de `#alertes`. Pas dans l'environnement `production`, qui
créerait un déploiement toutes les 5 minutes.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 58 tests verts.
- Le script lancé en local, sans webhook, dans l'ordre :
  - contre la prod, sans état : `HTTP 200` et `HTTP 401`, état « en ligne »
    enregistré ;
  - de nouveau contre la prod : état inchangé, rien à enregistrer ;
  - contre une adresse injoignable : 3 essais (40 s), carte 🔴, état « en
    panne » ;
  - de nouveau injoignable : aucune nouvelle carte ;
  - de nouveau contre la prod : carte 🟢 avec la durée de la panne.
- Un nom de domaine inconnu remonte `ENOTFOUND`.
- Pas encore vérifiés : le rendu réel de la carte dans Discord, et un passage
  planifié sur GitHub. La planification ne tourne que depuis `main` : à faire
  après la prochaine mise en production, avec *Run workflow*.
