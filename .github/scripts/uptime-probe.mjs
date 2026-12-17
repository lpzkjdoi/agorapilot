// Sonde de disponibilité externe de la production.
//
// Lancée toutes les 5 minutes par `uptime-probe.yml`, hors du VPS : si la prod
// tombe en entier, les notifications de l'application ne partent plus, et
// seule une sonde extérieure peut le dire.
//
// Deux contrôles, chacun refait jusqu'à 3 fois avant de conclure à une panne :
// - le site (`https://agorapilot.fr/`) doit répondre 200 ;
// - l'API (`/api/publications` sans session) doit répondre 401 : preuve que
//   le back répond et que la sécurité tient, sans compte ni jeton.
//
// Une panne n'est déclarée qu'après **2 passages ratés d'affilée** (soit
// environ 10 minutes) : depuis certains runners GitHub, le VPS est parfois
// injoignable alors qu'il répond partout ailleurs. Un seul passage raté met la
// sonde en état « suspect », sans carte ; le passage suivant tranche.
//
// Une carte Discord n'est envoyée **qu'au changement d'état** : à la panne,
// puis au retour à la normale, avec la durée de l'indisponibilité. L'état est
// gardé d'un run à l'autre dans un petit fichier JSON, que le workflow met en
// cache. Le run ne passe pas en échec quand la prod tombe : GitHub enverrait
// sinon un mail toutes les 5 minutes.
//
// - fonctions pures (`evaluate`, `nextState`, `buildAlertMessage`,
//   `buildRecoveryMessage`) testées par `uptime-probe.test.mjs` ;
// - exécuté directement (`node uptime-probe.mjs`), il lit sa configuration
//   dans l'environnement : PROD_URL, STATE_FILE, DISCORD_WEBHOOK_URL
//   (facultatif : sans lui, la carte est seulement écrite dans le journal).

import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const COLORS = Object.freeze({ down: 0xe74c3c, up: 0x2ecc71 });

/** Contrôles effectués à chaque passage. */
export const CHECKS = Object.freeze([
  { id: 'site', label: 'Site', path: '/', expected: 200 },
  { id: 'api', label: 'API', path: '/api/publications', expected: 401 },
]);

export const ATTEMPTS = 3;
/** Passages ratés d'affilée avant de déclarer la panne. */
export const CONFIRMATIONS = 2;
export const RETRY_DELAY_MS = 20_000;
export const TIMEOUT_MS = 10_000;

const SPACER = '\n​';

/**
 * Un contrôle : `outcome` vaut `{ status }` (code HTTP obtenu) ou
 * `{ error }` (délai dépassé, DNS, TLS…). Renvoie `{ ok, detail }`.
 */
export function evaluate(check, outcome) {
  if (outcome.error) return { ok: false, detail: outcome.error };
  if (outcome.status === check.expected) return { ok: true, detail: `HTTP ${outcome.status}` };
  return { ok: false, detail: `HTTP ${outcome.status} (${check.expected} attendu)` };
}

/**
 * État suivant et carte éventuelle, d'après l'état précédent et les résultats
 * du passage (`[{ check, ok, detail }]`). Un état précédent absent (premier
 * passage, cache expiré) compte comme « en ligne ».
 *
 * États : `up`, `suspect` (des passages ratés, pas encore assez pour conclure,
 * `failures` les compte) et `down`. `since` date le début de l'état ; pour une
 * panne, celui du premier passage raté.
 */
export function nextState(previous, results, now, confirmations = CONFIRMATIONS) {
  const failing = results.some((r) => !r.ok);
  const status = previous?.status;

  if (!failing) {
    if (status === 'down') {
      return { state: { status: 'up', since: now }, transition: 'recovered', downSince: previous.since };
    }
    // Un passage raté isolé est oublié, sans carte.
    if (status === 'up') return { state: previous, transition: null };
    return { state: { status: 'up', since: now }, transition: null };
  }

  if (status === 'down') return { state: previous, transition: null };

  const failures = (status === 'suspect' ? previous.failures : 0) + 1;
  const since = status === 'suspect' ? previous.since : now;
  if (failures >= confirmations) {
    return { state: { status: 'down', since }, transition: 'down' };
  }
  return { state: { status: 'suspect', since, failures }, transition: null };
}

/** « 1 h 05 min », « 12 min » ou « moins d'une minute ». */
export function formatOutage(startIso, endIso) {
  const ms = Date.parse(endIso) - Date.parse(startIso);
  if (Number.isNaN(ms) || ms < 0) return null;
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return "moins d'une minute";
  const h = Math.floor(minutes / 60);
  return h > 0 ? `${h} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`;
}

const unix = (iso) => Math.floor(Date.parse(iso) / 1000);

function card({ title, description, color, fields, info }) {
  return {
    username: 'AgoraPilot · sonde',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title,
        url: info.prodUrl,
        description: description + SPACER,
        color,
        fields: fields.map((f, i) => ({
          name: f.name,
          value: i < fields.length - 1 ? f.value + SPACER : f.value,
          inline: false,
        })),
        footer: { text: 'Sonde de disponibilité · GitHub Actions' },
        timestamp: info.now,
      },
    ],
  };
}

const host = (url) => new URL(url).host;
const runLink = (info) => (info.runUrl ? ` · [Run de la sonde](${info.runUrl})` : '');

/** Carte de panne : quels contrôles échouent et pourquoi. */
export function buildAlertMessage(results, info) {
  const lines = results.map((r) => `${r.ok ? '✅' : '❌'} **${r.check.label}** (\`${r.check.path}\`) : ${r.detail}`);
  const all = results.every((r) => !r.ok);
  return card({
    title: `🔴 ${host(info.prodUrl)} ne répond plus`,
    description: all
      ? `La production est injoignable depuis l’extérieur, sur ${CONFIRMATIONS} passages de la sonde d’affilée.`
      : `Une partie de la production ne répond plus normalement, sur ${CONFIRMATIONS} passages de la sonde d’affilée.`,
    color: COLORS.down,
    fields: [
      { name: '🧭 Contrôles', value: lines.join('\n') },
      {
        name: '🕒 Premier échec',
        value: `<t:${unix(info.detectedAt ?? info.now)}:t> (<t:${unix(info.detectedAt ?? info.now)}:R>)`,
      },
      { name: '🔗 Liens', value: `[Ouvrir AgoraPilot](${info.prodUrl})${runLink(info)}` },
    ],
    info,
  });
}

/** Carte de retour à la normale, avec la durée de la panne. */
export function buildRecoveryMessage(downSince, info) {
  const duration = formatOutage(downSince, info.now);
  return card({
    title: `🟢 ${host(info.prodUrl)} répond de nouveau`,
    description: 'Le site et l’API répondent normalement.',
    color: COLORS.up,
    fields: [
      {
        name: '⏱️ Indisponibilité',
        value: `${duration ?? 'durée inconnue'}, depuis <t:${unix(downSince)}:t>`,
      },
      { name: '🔗 Liens', value: `[Ouvrir AgoraPilot](${info.prodUrl})${runLink(info)}` },
    ],
    info,
  });
}

/** Un appel HTTP, sans suivre les redirections, borné dans le temps. */
async function probe(url) {
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': 'AgoraPilot-uptime-probe' },
    });
    return { status: res.status };
  } catch (e) {
    if (e.name === 'TimeoutError') return { error: `délai dépassé (${TIMEOUT_MS / 1000} s)` };
    // Node range la cause réseau dans `cause`, parfois dans un AggregateError
    // (une tentative par adresse IP) : on en garde le code (ECONNREFUSED…).
    const cause = e.cause?.errors?.[0] ?? e.cause;
    return { error: cause?.code ?? cause?.message ?? e.message };
  }
}

/** Contrôles du passage : ceux qui échouent sont refaits, jusqu'à ATTEMPTS fois. */
export async function runChecks(prodUrl, { fetchOutcome = probe, sleep, attempts = ATTEMPTS } = {}) {
  const wait = sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const base = prodUrl.replace(/\/+$/, '');
  let results = [];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const todo = attempt === 1 ? CHECKS : results.filter((r) => !r.ok).map((r) => r.check);
    const fresh = await Promise.all(
      todo.map(async (check) => ({ check, ...evaluate(check, await fetchOutcome(base + check.path)) })),
    );
    results = CHECKS.map((c) => fresh.find((r) => r.check.id === c.id) ?? results.find((r) => r.check.id === c.id));
    if (results.every((r) => r.ok)) break;
    if (attempt < attempts) await wait(RETRY_DELAY_MS);
  }
  return results;
}

function readState(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

async function post(url, message) {
  try {
    const res = await fetch(`${url}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (res.ok) return true;
    // Le corps de la réponse ne contient pas l'URL du webhook.
    console.log(`::warning::Carte Discord refusée : HTTP ${res.status} ${await res.text()}`);
  } catch (e) {
    console.log(`::warning::Carte Discord non envoyée : ${e.message}`);
  }
  return false;
}

async function main(env) {
  const stateFile = env.STATE_FILE ?? 'uptime-state.json';
  const info = {
    prodUrl: env.PROD_URL ?? 'https://agorapilot.fr',
    now: new Date().toISOString(),
    runUrl: env.GITHUB_RUN_ID
      ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
      : null,
  };
  const previous = readState(stateFile);
  const results = await runChecks(info.prodUrl);
  for (const r of results) console.log(`${r.ok ? 'OK ' : 'KO '} ${r.check.label} ${r.check.path} : ${r.detail}`);

  const { state, transition, downSince } = nextState(previous, results, new Date().toISOString());
  info.now = new Date().toISOString();
  let changed = JSON.stringify(state) !== JSON.stringify(previous);

  if (state.status === 'suspect') {
    console.log(`Passage raté ${state.failures}/${CONFIRMATIONS} : panne déclarée seulement si le suivant échoue aussi.`);
  }

  if (transition) {
    if (transition === 'down') info.detectedAt = state.since;
    const message = transition === 'down' ? buildAlertMessage(results, info) : buildRecoveryMessage(downSince, info);
    console.log(`Changement d'état : ${message.embeds[0].title}`);
    if (env.DISCORD_WEBHOOK_URL) {
      // Carte non partie : on garde l'ancien état, le prochain passage réessaiera.
      if (!(await post(env.DISCORD_WEBHOOK_URL, message))) changed = false;
    } else {
      console.log('::notice::SONDE_DISCORD_URL non renseigné : carte seulement écrite ici.');
      console.log(JSON.stringify(message, null, 2));
    }
  }

  if (changed) writeFileSync(stateFile, JSON.stringify(state));
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `changed=${changed}\nstatus=${changed ? state.status : previous?.status ?? state.status}\n`);
  if (env.GITHUB_STEP_SUMMARY) {
    const rows = results.map((r) => `| ${r.ok ? '✅' : '❌'} ${r.check.label} | \`${r.check.path}\` | ${r.detail} |`);
    appendFileSync(env.GITHUB_STEP_SUMMARY, ['| Contrôle | Chemin | Résultat |', '|---|---|---|', ...rows, ''].join('\n'));
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main(process.env);
}
