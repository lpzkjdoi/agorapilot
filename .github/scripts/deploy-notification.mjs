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

// Limites de Discord : 256 caractères de titre, 1024 par valeur de champ.
const FIELD_MAX = 1024;
const NOTES_MAX = 900;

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
 * Résumé des notes générées par GitHub : rubriques (`### …`) et titres des PR
 * (`* Titre by @x in https://…/pull/12`), sans auteurs ni « Full Changelog ».
 * Coupé à `max` caractères, avec le nombre de PR non affichées.
 */
export function summarizeReleaseNotes(body, max = NOTES_MAX) {
  if (!body) return null;
  const lines = [];
  let count = 0;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    const heading = line.match(/^#{2,3}\s+(.+)$/);
    if (heading) {
      if (/what'?s changed/i.test(heading[1])) continue;
      lines.push({ text: `**${heading[1]}**`, pr: false });
      continue;
    }
    const item = line.match(/^[*-]\s+(.+?)(?:\s+by\s+@\S+)?(?:\s+in\s+(https:\/\/\S+\/pull\/(\d+)))?$/);
    if (item && item[2]) {
      count++;
      lines.push({ text: `• ${item[1]} ([#${item[3]}](${item[2]}))`, pr: true });
    }
  }
  if (count === 0) return null;

  // Une rubrique sans PR à sa suite (coupée ou vide) ne s'affiche pas.
  const kept = [];
  let length = 0;
  let shown = 0;
  for (const [i, l] of lines.entries()) {
    if (!l.pr && !(lines[i + 1]?.pr)) continue;
    if (length + l.text.length + 1 > max) break;
    kept.push(l.text);
    length += l.text.length + 1;
    if (l.pr) shown++;
  }
  while (kept.length && !kept.at(-1).startsWith('•')) kept.pop();
  if (shown < count) kept.push(`… et ${count - shown} autre${count - shown > 1 ? 's' : ''}`);
  return kept.join('\n');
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
  const status = overallStatus(info.needs);
  const transition = transitionKind(info.previousVersion, info.version);
  const prev = isVersion(info.previousVersion) ? info.previousVersion : null;

  let title;
  let color;
  if (status === 'success') {
    ({ title, color } = {
      first: { title: `🎉 AgoraPilot ${info.version} est en production`, color: COLORS.success },
      upgrade: { title: `🚀 AgoraPilot ${info.version} est en production`, color: COLORS.success },
      redeploy: { title: `🔁 AgoraPilot ${info.version} redéployée en production`, color: COLORS.success },
      rollback: { title: `⏪ Retour arrière : AgoraPilot ${info.version} en production`, color: COLORS.rollback },
    }[transition.kind]);
  } else if (status === 'cancelled') {
    title = `⏹️ Déploiement de la ${info.version} annulé`;
    color = COLORS.cancelled;
  } else {
    title = `❌ Échec du déploiement de la ${info.version}`;
    color = COLORS.failure;
  }

  // Passage de version, en tête de la carte.
  // Sans version précédente connue, un échec ne dit rien de la production :
  // le job `deploy`, qui la relève, n'a peut-être pas tourné.
  const arrow = prev ? `**${prev} → ${info.version}**` : `**${info.version}**`;
  const detail = !prev && status !== 'success' ? 'version demandée' : {
    first: 'première version en production',
    upgrade: `version ${transition.level}`,
    redeploy: 'même version, redéployée',
    rollback: 'retour à une version antérieure',
  }[transition.kind];
  const description = [`${arrow} · ${detail}`];
  if (status !== 'success') {
    const deploy = info.needs?.deploy?.result;
    description.push(
      deploy === 'failure'
        ? `⚠️ Échec pendant le déploiement sur le VPS : vérifier que https://${info.prodHost ?? 'la production'} répond.`
        : `La production n'a pas été touchée${prev ? ` : la ${prev} reste en ligne` : ''}.`,
    );
  }

  const fields = [];

  // Notes de version : lien vers la Release, comparaison, résumé des PR.
  if (status === 'success') {
    const links = [`[Notes de la ${tag}](${info.releaseUrl ?? `${repoUrl}/releases/tag/${tag}`})`];
    if (prev && transition.kind !== 'redeploy') {
      links.push(`[Comparer v${prev}…${tag}](${repoUrl}/compare/v${prev}...${tag})`);
    }
    fields.push({ name: '📝 Changelog', value: links.join(' · '), inline: false });
    const notes = transition.kind === 'upgrade' || transition.kind === 'first'
      ? summarizeReleaseNotes(info.releaseBody)
      : null;
    if (notes) fields.push({ name: '📦 Au programme', value: truncate(notes, FIELD_MAX), inline: false });
  }

  // État de chaque job, quand l'un d'eux n'est pas allé au bout.
  const problems = Object.entries(JOB_LABELS)
    .filter(([job]) => ['failure', 'cancelled'].includes(info.needs?.[job]?.result))
    .map(([job, label]) => `${info.needs[job].result === 'failure' ? '❌' : '⏹️'} ${label}`);
  if (problems.length) {
    fields.push({
      name: status === 'success' ? '⚠️ À regarder' : '🧭 Étapes en échec',
      value: problems.join('\n'),
      inline: false,
    });
  }

  fields.push({
    name: '⚙️ Déclenché par',
    value: info.event === 'push' ? `tag ${tag} poussé par ${info.actor}` : `relance manuelle par ${info.actor}`,
    inline: true,
  });
  const duration = formatDuration(info.runStartedAt, info.now);
  if (duration) fields.push({ name: '⏱️ Durée', value: duration, inline: true });
  if (info.needs?.check?.result === 'success') {
    fields.push({
      name: '🐳 Images',
      value: info.imagesRebuilt ? 'construites et scannées' : 'réutilisées (déjà sur GHCR)',
      inline: true,
    });
  }

  const links = [];
  if (info.prodHost && status === 'success') links.push(`[Ouvrir AgoraPilot](https://${info.prodHost})`);
  links.push(`[Run GitHub Actions](${runUrl})`);
  fields.push({ name: '🔗 Liens', value: links.join(' · '), inline: false });

  return {
    username: 'AgoraPilot · déploiement',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: truncate(title, 256),
        url: runUrl,
        description: description.join('\n'),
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
