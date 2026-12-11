// Carte Discord envoyée à la fin de chaque run « Deploy prod ».
//
// Le job `notify` de `deploy-prod.yml` rassemble ce qu'on sait du run (résultat
// de chaque job, version en ligne avant le déploiement, notes de la Release) et
// ce module en fait un message de webhook Discord : une carte (embed) dont le
// titre dit si la version est en ligne, avec le passage de version, le lien vers
// les notes de version et le détail du run.
//
// - `buildDeployMessage(info)` : pur, testé par `deploy-notification.test.mjs`
//   (`node --test '.github/scripts/*.test.mjs'`) ;
// - exécuté directement (`node deploy-notification.mjs`), il lit `info` dans
//   l'environnement et poste la carte sur `DISCORD_WEBHOOK_URL`. Un envoi raté
//   n'échoue pas le run : la production, elle, est en ligne.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Couleurs des cartes (entiers RGB, comme les attend Discord). */
export const COLORS = Object.freeze({
  success: 0x2ecc71,
  rollback: 0xf39c12,
  failure: 0xe74c3c,
  cancelled: 0x95a5a6,
});

/** Noms lisibles des jobs de `deploy-prod.yml`, dans l'ordre du run. */
export const JOB_LABELS = Object.freeze({
  check: 'Vérification de la version',
  build: 'Build des images',
  scan: 'Scan Trivy',
  deploy: 'Déploiement sur le VPS',
  release: 'Publication de la Release',
});

// Limites de Discord : 256 caractères de titre, 1024 par valeur de case.
const FIELD_MAX = 1024;
const NOTES_MAX_LINES = 12;

/** Compare deux versions `X.Y.Z` ; renvoie <0, 0 ou >0. */
export function compareVersions(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}

const isVersion = (v) => /^\d+\.\d+\.\d+$/.test(v ?? '');

/**
 * Nature du passage de version : première mise en ligne, nouvelle version
 * (majeure, mineure ou corrective), redéploiement ou retour arrière.
 */
export function transitionKind(previous, version) {
  if (!isVersion(previous)) return { kind: 'first' };
  const cmp = compareVersions(version, previous);
  if (cmp === 0) return { kind: 'redeploy' };
  if (cmp < 0) return { kind: 'rollback' };
  const [pM, pm] = previous.split('.').map(Number);
  const [vM, vm] = version.split('.').map(Number);
  const level = vM !== pM ? 'majeure' : vm !== pm ? 'mineure' : 'corrective';
  return { kind: 'upgrade', level };
}

/** « 6 min 12 s » entre deux instants ISO ; null si l'un manque. */
export function formatDuration(startIso, endIso) {
  const start = Date.parse(startIso ?? '');
  const end = Date.parse(endIso ?? '');
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  const s = Math.round((end - start) / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

/**
 * Les PR des notes générées par GitHub, une par ligne, précédées de l'emoji de
 * leur rubrique (`### ✨ Nouveautés` → `✨ Titre`), sans auteurs, numéros ni
 * « Full Changelog ». Au plus `max` lignes, et de quoi tenir dans une case de
 * carte, puis le nombre de PR restantes.
 */
export function summarizeReleaseNotes(body, max = NOTES_MAX_LINES) {
  if (!body) return null;
  const items = [];
  let icon = '•';
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = line.match(/^#{2,3}\s+(.+)$/);
    if (heading) {
      // L'emoji en tête de rubrique, s'il y en a un.
      const first = heading[1].split(/\s+/)[0];
      icon = /\p{Extended_Pictographic}/u.test(first) ? first : '•';
      continue;
    }
    const item = line.match(/^[*-]\s+(.+?)(?:\s+by\s+@\S+)?\s+in\s+https:\/\/\S+\/pull\/\d+$/);
    if (item) items.push(`${icon} ${item[1]}`);
  }
  if (items.length === 0) return null;
  const shown = items.slice(0, max);
  // Place gardée pour la ligne « … et N autres modifications ».
  while (shown.length > 1 && shown.join('\n').length > FIELD_MAX - 40) shown.pop();
  const rest = items.length - shown.length;
  if (rest > 0) shown.push(`… et ${rest} autre${rest > 1 ? 's' : ''} modification${rest > 1 ? 's' : ''}`);
  return shown.join('\n');
}

const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Résultat global du run, d'après celui de chaque job (`toJSON(needs)`). */
export function overallStatus(needs) {
  const r = (job) => needs?.[job]?.result;
  if (r('deploy') === 'success') return 'success';
  const all = Object.values(needs ?? {}).map((j) => j?.result);
  if (all.includes('failure')) return 'failure';
  if (all.includes('cancelled')) return 'cancelled';
  return 'failure';
}

/**
 * Message de webhook Discord pour un run de déploiement.
 *
 * @param {object} info
 * @param {Record<string, {result: string}>} info.needs résultats des jobs
 * @param {string} info.version version déployée (`1.9.2`)
 * @param {string} [info.previousVersion] version en ligne avant le run
 * @param {'push'|'workflow_dispatch'} info.event déclencheur du run
 * @param {string} info.actor compte GitHub qui l'a déclenché
 * @param {string} info.repository `owner/repo`
 * @param {string} [info.serverUrl] `https://github.com`
 * @param {string|number} info.runId identifiant du run
 * @param {string} [info.runStartedAt] début du run (ISO)
 * @param {string} [info.now] fin du run (ISO)
 * @param {string} [info.prodHost] domaine de la production
 * @param {string} [info.sha] commit déployé
 * @param {boolean} [info.imagesRebuilt] images construites par ce run
 * @param {string} [info.releaseUrl] page de la Release
 * @param {string} [info.releaseBody] notes de la Release
 */
export function buildDeployMessage(info) {
  const server = info.serverUrl ?? 'https://github.com';
  const repoUrl = `${server}/${info.repository}`;
  const runUrl = `${repoUrl}/actions/runs/${info.runId}`;
  const tag = `v${info.version}`;
  const releaseUrl = info.releaseUrl ?? `${repoUrl}/releases/tag/${tag}`;
  const status = overallStatus(info.needs);
  const transition = transitionKind(info.previousVersion, info.version);
  const prev = isVersion(info.previousVersion) ? info.previousVersion : null;
  const v = info.version;

  // Discord affiche la description avant les cases : tout passe donc en cases,
  // pour ouvrir la carte sur la grille du passage de version. Les cases
  // `inline` consécutives se rangent par trois sur une ligne ; une case non
  // `inline` occupe toute la largeur.
  const cell = (name, value) => ({ name, value, inline: true });
  const block = (name, value) => ({ name, value: truncate(value, FIELD_MAX), inline: false });

  let title;
  let color;
  let url = runUrl;
  const fields = [];
  const links = [];

  // Étapes qui ne sont pas allées au bout. En cas de réussite, il peut s'agir
  // du scan Trivy ou de la Release : la version est en ligne, mais à vérifier.
  const problems = Object.entries(JOB_LABELS)
    .filter(([job]) => ['failure', 'cancelled'].includes(info.needs?.[job]?.result))
    .map(([job, label]) => `${info.needs[job].result === 'failure' ? '❌' : '⏹️'} ${label}`);

  if (status === 'success') {
    url = releaseUrl;
    ({ title, color } = {
      first: { title: `🎉 AgoraPilot ${v} est en ligne`, color: COLORS.success },
      upgrade: { title: `🚀 AgoraPilot ${v} est en ligne`, color: COLORS.success },
      redeploy: { title: `🔁 AgoraPilot ${v} a été redéployée`, color: COLORS.success },
      rollback: { title: `⏪ Retour à AgoraPilot ${v}`, color: COLORS.rollback },
    }[transition.kind]);

    fields.push(
      cell('Avant', prev ?? '—'),
      cell('Après', `**${v}**`),
      cell('Nature', {
        first: 'première mise en ligne',
        upgrade: `version ${transition.level}`,
        redeploy: 'redéploiement',
        rollback: 'retour arrière',
      }[transition.kind]),
    );

    const notes = transition.kind === 'upgrade' || transition.kind === 'first'
      ? summarizeReleaseNotes(info.releaseBody)
      : null;
    if (notes) fields.push(block('Au programme', notes));
    if (problems.length) fields.push(block('À vérifier', problems.join('\n')));

    links.push(`📝 [Notes de version](${releaseUrl})`);
    if (prev && transition.kind === 'upgrade') {
      links.push(`🔀 [Comparer](${repoUrl}/compare/v${prev}...${tag})`);
    }
    if (info.prodHost) links.push(`🌐 [Ouvrir AgoraPilot](https://${info.prodHost})`);
  } else {
    const cancelled = status === 'cancelled';
    title = cancelled ? `⏹️ Déploiement de la ${v} annulé` : `❌ Le déploiement de la ${v} a échoué`;
    color = cancelled ? COLORS.cancelled : COLORS.failure;

    // Sans version précédente connue, on ne dit pas laquelle est en ligne :
    // le job `deploy`, qui la relève, n'a pas tourné.
    fields.push(
      cell('En ligne', prev ?? 'inchangée'),
      cell('Demandée', `**${v}**`),
      cell('Résultat', cancelled ? 'annulé' : 'échec'),
    );
    fields.push(
      block(
        'Production',
        info.needs?.deploy?.result === 'failure'
          ? `⚠️ L'échec a eu lieu pendant le déploiement sur le VPS : vérifier que https://${info.prodHost ?? 'la production'} répond.`
          : `Pas touchée${prev ? ` : la ${prev} reste en ligne` : ''}.`,
      ),
    );
    if (problems.length) fields.push(block('Étape en échec', problems.join('\n')));
  }
  links.push(`⚙️ [Voir le run](${runUrl})`);
  fields.push(block('Liens', links.join('  ·  ')));

  fields.push(cell('Par', `${info.actor} · ${info.event === 'push' ? `tag ${tag}` : 'relance manuelle'}`));
  const duration = formatDuration(info.runStartedAt, info.now);
  if (duration) fields.push(cell('Durée', duration));
  if (info.needs?.check?.result === 'success') {
    fields.push(cell('Images', info.imagesRebuilt ? 'construites' : 'réutilisées'));
  }

  return {
    username: 'AgoraPilot · déploiement',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: truncate(title, 256),
        url,
        color,
        fields,
        footer: { text: `AgoraPilot · prod${info.sha ? ` · ${info.sha.slice(0, 7)}` : ''}` },
        timestamp: info.now ?? new Date().toISOString(),
      },
    ],
  };
}

/** Lit `info` dans l'environnement du job `notify`. */
export function infoFromEnv(env) {
  let release = {};
  if (env.RELEASE_JSON) {
    try {
      release = JSON.parse(readFileSync(env.RELEASE_JSON, 'utf8'));
    } catch {
      release = {};
    }
  }
  return {
    needs: JSON.parse(env.NEEDS_JSON || '{}'),
    version: (env.VERSION ?? '').replace(/^v/, ''),
    previousVersion: env.PREVIOUS_VERSION,
    event: env.GITHUB_EVENT_NAME,
    actor: env.GITHUB_ACTOR,
    repository: env.GITHUB_REPOSITORY,
    serverUrl: env.GITHUB_SERVER_URL,
    runId: env.GITHUB_RUN_ID,
    runStartedAt: env.RUN_STARTED_AT,
    now: new Date().toISOString(),
    prodHost: env.PROD_HOST,
    sha: env.DEPLOYED_SHA,
    imagesRebuilt: env.IMAGES_REBUILT === 'true',
    releaseUrl: release.url,
    releaseBody: release.body,
  };
}

async function main() {
  const message = buildDeployMessage(infoFromEnv(process.env));
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) {
    console.log('::notice::DISCORD_DEPLOIEMENTS_URL non renseigné : aucune notification envoyée.');
    console.log(JSON.stringify(message, null, 2));
    return;
  }
  try {
    const res = await fetch(`${url}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (!res.ok) {
      // Le corps de la réponse ne contient pas l'URL du webhook.
      console.log(`::warning::Notification Discord refusée : HTTP ${res.status} ${await res.text()}`);
      return;
    }
    console.log(`Notification envoyée : ${message.embeds[0].title}`);
  } catch (e) {
    console.log(`::warning::Notification Discord non envoyée : ${e.message}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
