# 2026-12-14 — Dependabot mensuel, sans montées majeures front et back

## Contexte

Le lundi 2026-12-14, Dependabot a ouvert dix PR d'un coup. Six étaient des
montées majeures (TypeScript 7, ESLint 10, Vitest 5 et son module de
couverture, jsdom 31, `docker/build-push-action` v7) et cassaient la CI. Chaque
majeure arrivait isolée, ce qui faisait l'essentiel du bruit.

## Changements

`.github/dependabot.yml` :

- les trois écosystèmes (actions GitHub, npm du front, Maven du back) passent
  d'un rythme hebdomadaire à un rythme **mensuel** ;
- front et back **ignorent les montées majeures** (`version-update:semver-major`
  sur toutes les dépendances). Il ne reste qu'une PR groupée de correctifs et de
  versions mineures par écosystème. Les majeures se font à la main, quand on le
  décide ;
- les actions GitHub gardent leurs majeures, qui se fusionnent presque toujours
  telles quelles.

## Vérification

- Fichier relu et chargé avec un analyseur YAML : trois écosystèmes en
  `monthly`, règle `ignore` présente sur npm et Maven uniquement.
- Dependabot lit sa configuration sur la branche par défaut, `main` : le
  nouveau réglage s'applique une fois `develop` fusionnée dans `main`. GitHub
  la valide à ce moment-là (*Insights → Dependency graph → Dependabot*).
