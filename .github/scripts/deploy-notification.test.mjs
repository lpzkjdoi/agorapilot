import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  COLORS,
  SPACER,
  buildDeployMessage,
  compareVersions,
  formatDuration,
  infoFromEnv,
  overallStatus,
  transitionKind,
} from './deploy-notification.mjs';

const ok = { result: 'success' };
const skipped = { result: 'skipped' };
const failure = { result: 'failure' };

const info = (overrides) => ({
  needs: { check: ok, build: ok, scan: ok, deploy: ok, release: ok },
  version: '1.9.2',
  previousVersion: '1.9.1',
  event: 'push',
  actor: 'lpzkjdoi',
  repository: 'lpzkjdoi/agorapilot',
  serverUrl: 'https://github.com',
  runId: 42,
  runStartedAt: '2026-12-11T10:00:00Z',
  now: '2026-12-11T10:06:12Z',
  prodHost: 'agorapilot.fr',
  sha: '5fb9e11418b8a09b522f9af2e61f26b8622396a5',
  releaseUrl: 'https://github.com/lpzkjdoi/agorapilot/releases/tag/v1.9.2',
  ...overrides,
});

const embed = (overrides) => buildDeployMessage(info(overrides)).embeds[0];
// Valeur d'un champ, sans la ligne d'espacement ajoutée sous chaque partie.
const field = (e, name) => e.fields.find((f) => f.name.includes(name))?.value.replace(SPACER, '');
const names = (e) => e.fields.map((f) => f.name);

describe('compareVersions', () => {
  it('compare numériquement chaque partie', () => {
    assert.ok(compareVersions('1.10.0', '1.9.9') > 0);
    assert.ok(compareVersions('1.9.1', '1.9.2') < 0);
    assert.equal(compareVersions('2.0.0', '2.0.0'), 0);
  });
});

describe('transitionKind', () => {
  it('distingue les niveaux de version', () => {
    assert.deepEqual(transitionKind('1.9.1', '1.9.2'), { kind: 'upgrade', level: 'corrective' });
    assert.deepEqual(transitionKind('1.9.2', '1.10.0'), { kind: 'upgrade', level: 'mineure' });
    assert.deepEqual(transitionKind('1.9.2', '2.0.0'), { kind: 'upgrade', level: 'majeure' });
  });

  it('reconnaît redéploiement, retour arrière et première mise en ligne', () => {
    assert.equal(transitionKind('1.9.2', '1.9.2').kind, 'redeploy');
    assert.equal(transitionKind('1.9.2', '1.9.1').kind, 'rollback');
    assert.equal(transitionKind('', '1.0.0').kind, 'first');
    assert.equal(transitionKind(undefined, '1.0.0').kind, 'first');
  });
});

describe('formatDuration', () => {
  it('formate en minutes et secondes', () => {
    assert.equal(formatDuration('2026-12-11T10:00:00Z', '2026-12-11T10:06:02Z'), '6 min 02 s');
    assert.equal(formatDuration('2026-12-11T10:00:00Z', '2026-12-11T10:00:45Z'), '45 s');
  });

  it('renvoie null sans début connu', () => {
    assert.equal(formatDuration(undefined, '2026-12-11T10:00:45Z'), null);
  });
});

describe('overallStatus', () => {
  it('réussi dès que le déploiement a réussi', () => {
    assert.equal(overallStatus({ check: ok, build: ok, scan: failure, deploy: ok, release: failure }), 'success');
  });

  it('échec ou annulation sinon', () => {
    assert.equal(overallStatus({ check: ok, build: failure, deploy: skipped }), 'failure');
    assert.equal(overallStatus({ check: ok, build: { result: 'cancelled' }, deploy: skipped }), 'cancelled');
  });
});

describe('infoFromEnv', () => {
  it('retire le v d’un nom de tag', () => {
    assert.equal(infoFromEnv({ VERSION: 'v1.9.2' }).version, '1.9.2');
    assert.equal(infoFromEnv({ VERSION: '1.9.2' }).version, '1.9.2');
  });

  it('lit le résultat des jobs', () => {
    assert.deepEqual(infoFromEnv({ NEEDS_JSON: '{"deploy":{"result":"success"}}' }).needs, { deploy: { result: 'success' } });
  });
});

describe('buildDeployMessage', () => {
  it('annonce une nouvelle version : passage de version, changelog, durée, liens', () => {
    const e = embed();
    assert.equal(e.title, '🚀 AgoraPilot 1.9.2 est en production');
    assert.equal(e.color, COLORS.success);
    assert.equal(e.description, `**1.9.1 → 1.9.2** · version corrective${SPACER}`);
    assert.deepEqual(names(e), ['📝 Changelog', '⏱️ Durée', '🔗 Liens']);
    assert.equal(
      field(e, 'Changelog'),
      '[Notes de la v1.9.2](https://github.com/lpzkjdoi/agorapilot/releases/tag/v1.9.2)' +
        ' · [Comparer v1.9.1…v1.9.2](https://github.com/lpzkjdoi/agorapilot/compare/v1.9.1...v1.9.2)',
    );
    assert.equal(field(e, 'Durée'), '6 min 12 s');
    assert.equal(
      field(e, 'Liens'),
      '[Ouvrir AgoraPilot](https://agorapilot.fr) · [Run GitHub Actions](https://github.com/lpzkjdoi/agorapilot/actions/runs/42)',
    );
    assert.equal(e.url, 'https://github.com/lpzkjdoi/agorapilot/actions/runs/42');
    assert.equal(e.footer.text, 'AgoraPilot · prod · 5fb9e11');
  });

  it('sépare chaque partie par une ligne vide, sauf après la dernière', () => {
    const e = embed();
    assert.ok(e.description.endsWith(SPACER));
    assert.ok(e.fields.slice(0, -1).every((f) => f.value.endsWith(SPACER)));
    assert.ok(!e.fields.at(-1).value.endsWith(SPACER));
    assert.ok(e.fields.every((f) => f.inline === false));
  });

  it('ne pingue personne', () => {
    assert.deepEqual(buildDeployMessage(info()).allowed_mentions, { parse: [] });
  });

  it('signale un retour arrière', () => {
    const e = embed({ version: '1.9.1', previousVersion: '1.9.2', event: 'workflow_dispatch' });
    assert.equal(e.title, '⏪ Retour arrière : AgoraPilot 1.9.1 en production');
    assert.equal(e.color, COLORS.rollback);
    assert.match(e.description, /^\*\*1\.9\.2 → 1\.9\.1\*\* · retour à une version antérieure/);
  });

  it('signale un redéploiement sans lien de comparaison', () => {
    const e = embed({ previousVersion: '1.9.2', event: 'workflow_dispatch' });
    assert.equal(e.title, '🔁 AgoraPilot 1.9.2 redéployée en production');
    assert.doesNotMatch(field(e, 'Changelog'), /compare/);
  });

  it('annonce la première mise en production', () => {
    const e = embed({ previousVersion: '' });
    assert.equal(e.title, '🎉 AgoraPilot 1.9.2 est en production');
    assert.match(e.description, /^\*\*1\.9\.2\*\* · première version en production/);
  });

  it('signale un échec de build : la production est intacte', () => {
    const e = embed({ needs: { check: ok, build: failure, scan: skipped, deploy: skipped, release: skipped } });
    assert.equal(e.title, '❌ Échec du déploiement de la 1.9.2');
    assert.equal(e.color, COLORS.failure);
    assert.match(e.description, /La production n'a pas été touchée : la 1\.9\.1 reste en ligne\./);
    assert.deepEqual(names(e), ['🧭 Étapes en échec', '⏱️ Durée', '🔗 Liens']);
    assert.equal(field(e, 'Étapes en échec'), '❌ Build des images');
    assert.doesNotMatch(field(e, 'Liens'), /Ouvrir AgoraPilot/);
  });

  it('ne parle pas de première version quand la version en ligne est inconnue', () => {
    const e = embed({
      previousVersion: '',
      needs: { check: ok, build: failure, scan: skipped, deploy: skipped, release: skipped },
    });
    assert.equal(e.description, `**1.9.2** · version demandée\nLa production n'a pas été touchée.${SPACER}`);
  });

  it('signale un échec pendant le déploiement sur le VPS', () => {
    const e = embed({ needs: { check: ok, build: ok, scan: ok, deploy: failure, release: skipped } });
    assert.match(e.description, /Échec pendant le déploiement sur le VPS : vérifier que https:\/\/agorapilot\.fr répond\./);
  });

  it('prévient d’un scan ou d’une Release en échec malgré une version en ligne', () => {
    const e = embed({ needs: { check: ok, build: ok, scan: failure, deploy: ok, release: failure } });
    assert.equal(e.title, '🚀 AgoraPilot 1.9.2 est en production');
    assert.deepEqual(names(e), ['📝 Changelog', '⚠️ À regarder', '⏱️ Durée', '🔗 Liens']);
    assert.equal(field(e, 'À regarder'), '❌ Scan Trivy\n❌ Publication de la Release');
  });

  it('explique un déploiement bloqué par le scan Trivy', () => {
    const e = embed({ needs: { check: ok, build: ok, scan: failure, deploy: skipped, release: skipped } });
    assert.equal(e.title, '❌ Échec du déploiement de la 1.9.2');
    assert.match(e.description, /La production n'a pas été touchée : la 1\.9\.1 reste en ligne\./);
    assert.match(e.description, /🛡️ Vulnérabilités HIGH\/CRITICAL corrigeables/);
    assert.equal(field(e, 'Étapes en échec'), '❌ Scan Trivy');
  });

  it('ne parle pas de vulnérabilités pour un échec de build', () => {
    const e = embed({ needs: { check: ok, build: failure, scan: skipped, deploy: skipped, release: skipped } });
    assert.doesNotMatch(e.description, /Vulnérabilités/);
  });

  it('signale une version refusée dès la vérification', () => {
    const e = embed({ needs: { check: failure, build: skipped, scan: skipped, deploy: skipped, release: skipped } });
    assert.equal(field(e, 'Étapes en échec'), '❌ Vérification de la version');
  });

  it('omet la durée quand le début du run est inconnu', () => {
    const e = embed({ runStartedAt: undefined });
    assert.deepEqual(names(e), ['📝 Changelog', '🔗 Liens']);
  });
});
