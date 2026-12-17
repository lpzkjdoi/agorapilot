# 2026-12-17 — Sonde : panne confirmée sur 2 passages

## Contexte

Au premier lancement de la sonde de disponibilité, juste après la mise en
production de la v1.0.4, la sonde a déclaré la prod en panne : site et API en
délai dépassé, malgré 3 essais. Une carte 🔴 est partie dans `#alertes`. Le
site répondait pourtant en 0,15 s depuis le Mac, et le passage suivant, une
minute plus tard, a envoyé la carte 🟢.

Le même jour, la première tentative de « Deploy prod » avait échoué sur un
délai de connexion SSH au même VPS. La tentative suivante est passée.

Depuis certains runners GitHub, le VPS est donc parfois injoignable, sur tous
les ports, alors qu'il répond partout ailleurs. La piste la plus probable est
un blocage par adresse IP, côté VPS ou Hostinger (fail2ban, pare-feu). Les
runners partagent leurs adresses avec d'autres utilisateurs de GitHub. Ce
blocage reste à vérifier avec un accès root.

## Changements

- `.github/scripts/uptime-probe.mjs` :
  - nouvel état `suspect` : un passage raté ne déclenche plus de carte. Le
    passage suivant tranche : s'il réussit, retour à `up` sans carte ; s'il
    échoue, panne déclarée ;
  - nombre de passages : `CONFIRMATIONS = 2`. Avec un passage toutes les 5
    minutes, une vraie panne est signalée en 10 minutes environ, au lieu de 5 ;
  - la carte 🔴 date la panne de son **premier** passage raté (champ « Premier
    échec »), et sa description précise les 2 passages.
- `docs/notifications.md` et en-tête du workflow : fonctionnement et délai
  d'alerte mis à jour, avec la raison.

## Vérification

- `node --test '.github/scripts/*.test.mjs'` : 62 tests verts. Ceux de
  `nextState` sont réécrits : suspect au premier échec, retour silencieux,
  panne au second échec datée du premier, réglage du nombre de passages.
- Séquence rejouée en local, sans webhook, contre la prod et un domaine
  inexistant :
  - en ligne ;
  - raté isolé : suspect, sans carte ;
  - en ligne, sans carte ;
  - raté : suspect ;
  - raté de nouveau : carte 🔴, datée du premier raté ;
  - en ligne : carte 🟢.
