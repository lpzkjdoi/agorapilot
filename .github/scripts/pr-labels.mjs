// Classement d'une pull request pour les notes de version générées par GitHub.
//
// Les notes d'une version (`gh release create --generate-notes`) listent les PR
// fusionnées depuis la version précédente, rangées par rubriques selon leurs
// labels (`.github/release.yml`). Ce module décide de ces labels à partir de ce
// qu'on sait d'une PR : son titre, ses branches et les fichiers qu'elle touche.
//
// - un label de **type** (une rubrique des notes), sauf si la PR en porte déjà
//   un : un label posé à la main l'emporte toujours ;
// - des labels de **zone** (front, back, infra), d'après les fichiers ;
// - `hors-notes` pour une PR qui n'a rien à faire dans les notes : la fusion de
//   `develop` dans `main` qui publie une version, par exemple.
//
// Testé par `pr-labels.test.mjs` : `node --test '.github/scripts/*.test.mjs'`.

/** Labels de type, dans l'ordre des rubriques des notes de version. */
export const TYPE_LABELS = Object.freeze({
  feature: 'nouveauté',
  improvement: 'amélioration',
  fix: 'correction',
  security: 'sécurité',
  docs: 'documentation',
  tech: 'technique',
  dependencies: 'dependencies',
});

export const EXCLUDED_LABEL = 'hors-notes';

export const ZONE_LABELS = Object.freeze({ front: 'front', back: 'back', infra: 'infra' });

/** Préfixes « conventional commits » encore présents dans d'anciens titres. */
const CONVENTIONAL = [
  [/^(feat|feature)\b/i, 'feature'],
  [/^(fix|hotfix|bugfix)\b/i, 'fix'],
  [/^docs?\b/i, 'docs'],
  [/^security\b/i, 'security'],
  [/^(chore|ci|build|refactor|test|tests|perf|style)\b/i, 'tech'],
];

/**
 * Premier mot du titre, à l'infinitif ou conjugué (« Corriger », « Corrige »).
 * L'ordre compte : la première règle qui reconnaît le mot gagne.
 */
const VERBS = [
  // `répar` sans `répartir` (« Répartit les diffusions » n'est pas une correction).
  [/^(corrig|correct|répar(?!t)|repar(?!t)|résou|resou|rétabl|retabl)/i, 'fix'],
  [/^(sécuris|securis|durci|protég|proteg)/i, 'security'],
  [/^document/i, 'docs'],
  [/^(migr|refactor|outill|épingl|epingl|allég|alleg|déplac|deplac|configur|instrument|nettoy)/i, 'tech'],
  [/^(amélior|amelior|adapt|rend|refond|simplifi|optimis|remplac|fiabilis|répart|repart|relai|relay|supprim|retir|harmonis|clarifi|demand)/i, 'improvement'],
  [/^(ajout|permet|cré|cre|intègr|integr|programm|export|import|affich|connect|notifi|exig|administr|trac|suiv|réserv|reserv|branch|propos|gér|ger|diffus)/i, 'feature'],
];

const isDoc = (f) => /\.md$/i.test(f) || f.startsWith('docs/');
const isInfra = (f) =>
  f.startsWith('.github/')
  || /^docker-compose[^/]*\.ya?ml$/.test(f)
  || /^\.env[^/]*\.example$/.test(f)
  || /^apps\/(back|front)\/Dockerfile$/.test(f)
  || f.startsWith('apps/front/docker/');

/** Type deviné à partir du titre seul, ou `null`. */
export function typeFromTitle(title) {
  const text = (title ?? '').trim();
  for (const [pattern, type] of CONVENTIONAL) {
    if (pattern.test(text)) return type;
  }
  const firstWord = text.split(/[\s:—–-]+/)[0] ?? '';
  for (const [pattern, type] of VERBS) {
    if (pattern.test(firstWord)) return type;
  }
  return null;
}

/** Zones touchées, d'après les chemins des fichiers modifiés. */
export function zonesFromFiles(files) {
  const zones = new Set();
  for (const file of files) {
    if (isInfra(file)) zones.add(ZONE_LABELS.infra);
    else if (file.startsWith('apps/front/')) zones.add(ZONE_LABELS.front);
    else if (file.startsWith('apps/back/')) zones.add(ZONE_LABELS.back);
  }
  return [...zones].sort();
}

/**
 * Labels à poser sur une PR.
 *
 * @param {object} pr
 * @param {string} pr.title
 * @param {string} pr.baseRef branche cible
 * @param {string} pr.headRef branche source
 * @param {string} [pr.author] login de l'auteur
 * @param {string[]} pr.files chemins modifiés
 * @param {string[]} [pr.labels] labels déjà présents
 * @returns {{ add: string[] }} labels à ajouter (jamais de retrait)
 */
export function labelsFor({ title, baseRef, headRef, author = '', files = [], labels = [] }) {
  const present = new Set(labels);
  const add = new Set(zonesFromFiles(files));

  // La PR qui publie une version reprend toutes les autres : la lister dans les
  // notes ferait doublon.
  if (baseRef === 'main' && headRef === 'develop') {
    add.add(EXCLUDED_LABEL);
  }

  const hasType = Object.values(TYPE_LABELS).some((label) => present.has(label));
  const excluded = present.has(EXCLUDED_LABEL) || add.has(EXCLUDED_LABEL);
  if (!hasType && !excluded) {
    add.add(TYPE_LABELS[guessType({ title, author, files })]);
  }

  for (const label of present) add.delete(label);
  return { add: [...add].sort() };
}

function guessType({ title, author, files }) {
  if (/dependabot/i.test(author)) return 'dependencies';

  const fromTitle = typeFromTitle(title);
  // Une correction ou un durcissement se lit dans le titre, quels que soient
  // les fichiers ; pour le reste, une PR qui ne touche que de la documentation
  // ou que de l'outillage se range d'après ses fichiers.
  if (fromTitle === 'fix' || fromTitle === 'security') return fromTitle;
  if (files.length > 0 && files.every(isDoc)) return 'docs';
  if (files.length > 0 && files.every((f) => isInfra(f) || isDoc(f))) return 'tech';
  return fromTitle ?? 'feature';
}
