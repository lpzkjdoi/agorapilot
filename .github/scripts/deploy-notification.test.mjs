import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  COLORS,
  buildDeployMessage,
  compareVersions,
  formatDuration,
  infoFromEnv,
  overallStatus,
  summarizeReleaseNotes,
  transitionKind,
} from './deploy-notification.mjs';

const ok = { result: 'success' };
const skipped = { result: 'skipped' };
const failure = { result: 'failure' };

const RELEASE_BODY = `🚀 Version 1.9.2 en production sur https://agorapilot.fr.

Images : \`ghcr.io/x/agorapilot-back:prod-1.9.2\`

## What's Changed
### ✨ Nouveautés
* Exporter une campagne en XLSX by @lpzkjdoi in https://github.com/lpzkjdoi/agorapilot/pull/120
### 🐛 Corrections
* Corriger la date de début by @lpzkjdoi in https://github.com/lpzkjdoi/agorapilot/pull/121
* Corriger l'ordre du calendrier by @lpzkjdoi in https://github.com/lpzkjdoi/agorapilot/pull/122

**Full Changelog**: https://github.com/lpzkjdoi/agorapilot/compare/v1.9.1...v1.9.2`;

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
  imagesRebuilt: true,
  releaseUrl: 'https://github.com/lpzkjdoi/agorapilot/releases/tag/v1.9.2',
  releaseBody: RELEASE_BODY,
  ...overrides,
});

const embed = (overrides) => buildDeployMessage(info(overrides)).embeds[0];
const field = (e, name) => e.fields.find((f) => f.name.includes(name))?.value;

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

describe('summarizeReleaseNotes', () => {
  it('une PR par ligne, précédée de l’emoji de sa rubrique, sans auteur ni numéro', () => {
    assert.equal(
      summarizeReleaseNotes(RELEASE_BODY),
      [
        '✨ Exporter une campagne en XLSX',
        '🐛 Corriger la date de début',
        "🐛 Corriger l'ordre du calendrier",
      ].join('\n'),
    );
  });

  it('coupe en indiquant le nombre de PR restantes', () => {
    assert.equal(
      summarizeReleaseNotes(RELEASE_BODY, 1),
      '✨ Exporter une campagne en XLSX\n… et 2 autres modifications',
    );
    assert.match(summarizeReleaseNotes(RELEASE_BODY, 2), /… et 1 autre modification$/);
  });

  it('met une puce quand la rubrique n’a pas d’emoji', () => {
    const body = '## What\'s Changed\n* Ajouter une page by @x in https://github.com/o/r/pull/3';
    assert.equal(summarizeReleaseNotes(body), '• Ajouter une page');
  });

  it('renvoie null sans PR', () => {
    assert.equal(summarizeReleaseNotes('**Full Changelog**: …'), null);
    assert.equal(summarizeReleaseNotes(undefined), null);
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
  it('annonce une nouvelle version : passage de version, contenu, liens', () => {
    const e = embed();
    assert.equal(e.title, '🚀 AgoraPilot 1.9.2 est en ligne');
    assert.equal(e.url, 'https://github.com/lpzkjdoi/agorapilot/releases/tag/v1.9.2');
    assert.equal(e.color, COLORS.success);
    assert.equal(
      e.description,
      [
        '**1.9.1 → 1.9.2** · version corrective',
        '',
        '✨ Exporter une campagne en XLSX',
        '🐛 Corriger la date de début',
        "🐛 Corriger l'ordre du calendrier",
        '',
        [
          '📝 [Notes de version](https://github.com/lpzkjdoi/agorapilot/releases/tag/v1.9.2)',
          '🔀 [Comparer](https://github.com/lpzkjdoi/agorapilot/compare/v1.9.1...v1.9.2)',
          '🌐 [Ouvrir AgoraPilot](https://agorapilot.fr)',
          '⚙️ [Voir le run](https://github.com/lpzkjdoi/agorapilot/actions/runs/42)',
        ].join('  ·  '),
      ].join('\n'),
    );
    assert.deepEqual(e.fields, [
      { name: 'Par', value: 'lpzkjdoi · tag v1.9.2', inline: true },
      { name: 'Durée', value: '6 min 12 s', inline: true },
      { name: 'Images', value: 'construites', inline: true },
    ]);
    assert.equal(e.footer.text, 'AgoraPilot · prod · 5fb9e11');
  });

  it('ne pingue personne', () => {
    assert.deepEqual(buildDeployMessage(info()).allowed_mentions, { parse: [] });
  });

  it('signale un retour arrière, sans contenu de version ni comparaison', () => {
    const e = embed({ version: '1.9.1', previousVersion: '1.9.2', event: 'workflow_dispatch', imagesRebuilt: false });
    assert.equal(e.title, '⏪ Retour à AgoraPilot 1.9.1');
    assert.equal(e.color, COLORS.rollback);
    assert.match(e.description, /^\*\*1\.9\.2 → 1\.9\.1\*\* · retour à une version antérieure\n\n📝/);
    assert.doesNotMatch(e.description, /Comparer|Exporter/);
    assert.equal(field(e, 'Par'), 'lpzkjdoi · relance manuelle');
    assert.equal(field(e, 'Images'), 'réutilisées');
  });

  it('signale un redéploiement sans lien de comparaison', () => {
    const e = embed({ previousVersion: '1.9.2', event: 'workflow_dispatch' });
    assert.equal(e.title, '🔁 AgoraPilot 1.9.2 a été redéployée');
    assert.match(e.description, /^\*\*1\.9\.2\*\* · même version, redéployée/);
    assert.doesNotMatch(e.description, /Comparer/);
  });

  it('annonce la première mise en production', () => {
    const e = embed({ previousVersion: '' });
    assert.equal(e.title, '🎉 AgoraPilot 1.9.2 est en ligne');
    assert.match(e.description, /^\*\*1\.9\.2\*\* · première version en production\n\n✨ Exporter/);
  });

  it('signale un échec de build : la production est intacte', () => {
    const e = embed({ needs: { check: ok, build: failure, scan: skipped, deploy: skipped, release: skipped } });
    assert.equal(e.title, '❌ Le déploiement de la 1.9.2 a échoué');
    assert.equal(e.url, 'https://github.com/lpzkjdoi/agorapilot/actions/runs/42');
    assert.equal(e.color, COLORS.failure);
    assert.equal(
      e.description,
      [
        "**1.9.1 → 1.9.2** n'a pas abouti.",
        "La production n'a pas été touchée : la 1.9.1 reste en ligne.",
        '',
        '**Étape en échec**',
        '❌ Build des images',
        '',
        '⚙️ [Voir le run](https://github.com/lpzkjdoi/agorapilot/actions/runs/42)',
      ].join('\n'),
    );
  });

  it('ne dit pas quelle version reste en ligne quand elle est inconnue', () => {
    const e = embed({
      previousVersion: '',
      needs: { check: ok, build: failure, scan: skipped, deploy: skipped, release: skipped },
    });
    assert.match(e.description, /^\*\*1\.9\.2\*\* n'a pas abouti\.\nLa production n'a pas été touchée\.\n/);
  });

  it('signale un échec pendant le déploiement sur le VPS', () => {
    const e = embed({ needs: { check: ok, build: ok, scan: ok, deploy: failure, release: skipped } });
    assert.match(e.description, /pendant le déploiement sur le VPS : vérifier que https:\/\/agorapilot\.fr répond\./);
    assert.match(e.description, /❌ Déploiement sur le VPS/);
  });

  it('signale une annulation', () => {
    const e = embed({ needs: { check: ok, build: { result: 'cancelled' }, scan: skipped, deploy: skipped, release: skipped } });
    assert.equal(e.title, '⏹️ Déploiement de la 1.9.2 annulé');
    assert.equal(e.color, COLORS.cancelled);
  });

  it('prévient d’un scan ou d’une Release en échec malgré une version en ligne', () => {
    const e = embed({ needs: { check: ok, build: ok, scan: failure, deploy: ok, release: failure } });
    assert.equal(e.title, '🚀 AgoraPilot 1.9.2 est en ligne');
    assert.match(e.description, /\*\*À vérifier\*\*\n❌ Scan Trivy\n❌ Publication de la Release\n\n📝/);
  });

  it('signale une version refusée dès la vérification', () => {
    const e = embed({ needs: { check: failure, build: skipped, scan: skipped, deploy: skipped, release: skipped } });
    assert.match(e.description, /❌ Vérification de la version/);
    assert.equal(field(e, 'Images'), undefined);
  });
});
