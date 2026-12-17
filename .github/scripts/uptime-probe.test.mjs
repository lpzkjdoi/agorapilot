import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  ATTEMPTS,
  CHECKS,
  COLORS,
  CONFIRMATIONS,
  buildAlertMessage,
  buildRecoveryMessage,
  evaluate,
  formatOutage,
  nextState,
  runChecks,
} from './uptime-probe.mjs';

const [site, api] = CHECKS;
const up = [
  { check: site, ok: true, detail: 'HTTP 200' },
  { check: api, ok: true, detail: 'HTTP 401' },
];
const siteDown = [
  { check: site, ok: false, detail: 'HTTP 502 (200 attendu)' },
  { check: api, ok: true, detail: 'HTTP 401' },
];
const allDown = [
  { check: site, ok: false, detail: 'ECONNREFUSED' },
  { check: api, ok: false, detail: 'ECONNREFUSED' },
];
const T0 = '2026-12-17T10:00:00.000Z';
const T1 = '2026-12-17T10:23:00.000Z';
const info = { prodUrl: 'https://agorapilot.fr', now: T1, runUrl: 'https://github.com/o/r/actions/runs/7' };

describe('evaluate', () => {
  it('accepte le code attendu', () => {
    assert.deepEqual(evaluate(site, { status: 200 }), { ok: true, detail: 'HTTP 200' });
    assert.deepEqual(evaluate(api, { status: 401 }), { ok: true, detail: 'HTTP 401' });
  });

  it("refuse un autre code, même 200 sur l'API (sécurité désactivée)", () => {
    assert.deepEqual(evaluate(api, { status: 200 }), { ok: false, detail: 'HTTP 200 (401 attendu)' });
    assert.deepEqual(evaluate(site, { status: 502 }), { ok: false, detail: 'HTTP 502 (200 attendu)' });
  });

  it('refuse une erreur réseau', () => {
    assert.deepEqual(evaluate(site, { error: 'ENOTFOUND' }), { ok: false, detail: 'ENOTFOUND' });
  });
});

describe('nextState', () => {
  const T2 = '2026-12-17T10:28:00.000Z';

  it('attend 2 passages ratés par défaut', () => {
    assert.equal(CONFIRMATIONS, 2);
  });

  it('sans état précédent et tout va bien : en ligne, sans carte', () => {
    const r = nextState(null, up, T0);
    assert.deepEqual(r.state, { status: 'up', since: T0 });
    assert.equal(r.transition, null);
  });

  it('en ligne et tout va bien : état inchangé', () => {
    const previous = { status: 'up', since: T0 };
    const r = nextState(previous, up, T1);
    assert.deepEqual(r.state, previous);
    assert.equal(r.transition, null);
  });

  it('un premier passage raté rend suspect, sans carte', () => {
    const r = nextState({ status: 'up', since: T0 }, siteDown, T1);
    assert.deepEqual(r.state, { status: 'suspect', since: T1, failures: 1 });
    assert.equal(r.transition, null);
  });

  it('sans état précédent et en échec : suspect aussi, sans carte', () => {
    const r = nextState(null, allDown, T0);
    assert.equal(r.state.status, 'suspect');
    assert.equal(r.transition, null);
  });

  it('suspect puis tout va bien : de nouveau en ligne, sans carte (fausse alerte évitée)', () => {
    const r = nextState({ status: 'suspect', since: T1, failures: 1 }, up, T2);
    assert.deepEqual(r.state, { status: 'up', since: T2 });
    assert.equal(r.transition, null);
  });

  it('suspect puis un second passage raté : panne, datée du premier échec', () => {
    const r = nextState({ status: 'suspect', since: T1, failures: 1 }, allDown, T2);
    assert.deepEqual(r.state, { status: 'down', since: T1 });
    assert.equal(r.transition, 'down');
  });

  it('le nombre de passages se règle : 1 alerte tout de suite, 3 attend un passage de plus', () => {
    assert.equal(nextState({ status: 'up', since: T0 }, allDown, T1, 1).transition, 'down');

    const second = nextState({ status: 'suspect', since: T1, failures: 1 }, allDown, T2, 3);
    assert.deepEqual(second.state, { status: 'suspect', since: T1, failures: 2 });
    assert.equal(second.transition, null);
  });

  it('déjà en panne : pas de nouvelle carte, début de panne gardé', () => {
    const previous = { status: 'down', since: T0 };
    const r = nextState(previous, allDown, T1);
    assert.deepEqual(r.state, previous);
    assert.equal(r.transition, null);
  });

  it('en panne puis tout va bien : retour à la normale, avec le début de la panne', () => {
    const r = nextState({ status: 'down', since: T0 }, up, T1);
    assert.deepEqual(r.state, { status: 'up', since: T1 });
    assert.equal(r.transition, 'recovered');
    assert.equal(r.downSince, T0);
  });
});

describe('formatOutage', () => {
  it('formate minutes et heures', () => {
    assert.equal(formatOutage(T0, '2026-12-17T10:00:20Z'), "moins d'une minute");
    assert.equal(formatOutage(T0, T1), '23 min');
    assert.equal(formatOutage(T0, '2026-12-17T11:05:00Z'), '1 h 05 min');
  });

  it('renvoie null sur des dates invalides', () => {
    assert.equal(formatOutage('n/a', T1), null);
    assert.equal(formatOutage(T1, T0), null);
  });
});

describe('buildAlertMessage', () => {
  it('panne totale : titre, couleur et détail de chaque contrôle', () => {
    const m = buildAlertMessage(allDown, info);
    const e = m.embeds[0];
    assert.equal(e.title, '🔴 agorapilot.fr ne répond plus');
    assert.equal(e.color, COLORS.down);
    assert.match(e.description, /injoignable/);
    assert.match(e.description, /2 passages de la sonde/);
    assert.match(e.fields[0].value, /❌ \*\*Site\*\* \(`\/`\) : ECONNREFUSED/);
    assert.match(e.fields[0].value, /❌ \*\*API\*\* \(`\/api\/publications`\) : ECONNREFUSED/);
    assert.match(e.fields.at(-1).value, /\[Run de la sonde\]\(https:\/\/github\.com\/o\/r\/actions\/runs\/7\)/);
    assert.deepEqual(m.allowed_mentions, { parse: [] });
  });

  it('panne partielle : le contrôle qui passe est marqué ✅', () => {
    const e = buildAlertMessage(siteDown, info).embeds[0];
    assert.match(e.description, /Une partie/);
    assert.match(e.fields[0].value, /✅ \*\*API\*\*/);
  });

  it('premier échec au format Discord <t:…>, à défaut l’heure de la carte', () => {
    const e = buildAlertMessage(allDown, { ...info, detectedAt: T0 }).embeds[0];
    assert.equal(e.fields[1].name, '🕒 Premier échec');
    assert.match(e.fields[1].value, new RegExp(`<t:${Date.parse(T0) / 1000}:t>`));

    const fallback = buildAlertMessage(allDown, info).embeds[0];
    assert.match(fallback.fields[1].value, new RegExp(`<t:${Date.parse(T1) / 1000}:t>`));
  });
});

describe('buildRecoveryMessage', () => {
  it('titre, couleur et durée de la panne', () => {
    const e = buildRecoveryMessage(T0, info).embeds[0];
    assert.equal(e.title, '🟢 agorapilot.fr répond de nouveau');
    assert.equal(e.color, COLORS.up);
    assert.match(e.fields[0].value, /^23 min, depuis <t:\d+:t>/);
  });

  it('sans run GitHub (lancement local) : pas de lien de run', () => {
    const e = buildRecoveryMessage(T0, { ...info, runUrl: null }).embeds[0];
    assert.doesNotMatch(e.fields.at(-1).value, /Run de la sonde/);
  });
});

describe('runChecks', () => {
  const noSleep = async () => {};

  it('tout passe du premier coup : un seul essai par contrôle', async () => {
    const calls = [];
    const fetchOutcome = async (url) => {
      calls.push(url);
      return { status: url.endsWith('/api/publications') ? 401 : 200 };
    };
    const r = await runChecks('https://agorapilot.fr/', { fetchOutcome, sleep: noSleep });
    assert.deepEqual(calls, ['https://agorapilot.fr/', 'https://agorapilot.fr/api/publications']);
    assert.ok(r.every((x) => x.ok));
  });

  it('un échec passager est rattrapé, seul le contrôle en échec est refait', async () => {
    const calls = [];
    let siteCalls = 0;
    const fetchOutcome = async (url) => {
      calls.push(url);
      if (url.endsWith('/api/publications')) return { status: 401 };
      return ++siteCalls === 1 ? { error: 'ETIMEDOUT' } : { status: 200 };
    };
    const r = await runChecks('https://agorapilot.fr', { fetchOutcome, sleep: noSleep });
    assert.equal(calls.filter((u) => u.endsWith('/api/publications')).length, 1);
    assert.equal(siteCalls, 2);
    assert.ok(r.every((x) => x.ok));
  });

  it(`une panne durable est confirmée après ${ATTEMPTS} essais`, async () => {
    let n = 0;
    const sleeps = [];
    const fetchOutcome = async () => {
      n++;
      return { status: 503 };
    };
    const r = await runChecks('https://agorapilot.fr', {
      fetchOutcome,
      sleep: async (ms) => sleeps.push(ms),
    });
    assert.equal(n, ATTEMPTS * CHECKS.length);
    assert.equal(sleeps.length, ATTEMPTS - 1);
    assert.deepEqual(r.map((x) => x.ok), [false, false]);
    assert.equal(r[0].check.id, 'site');
  });
});
