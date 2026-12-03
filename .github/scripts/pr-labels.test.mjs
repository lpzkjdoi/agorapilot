import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { EXCLUDED_LABEL, labelsFor, typeFromTitle, zonesFromFiles } from './pr-labels.mjs';

const pr = (overrides) => ({
  title: 'Ajouter une page',
  baseRef: 'develop',
  headRef: 'claude/page',
  author: 'lpzkjdoi',
  files: ['apps/front/src/app/page.component.ts'],
  labels: [],
  ...overrides,
});

describe('typeFromTitle', () => {
  it('reconnaît le verbe à l’infinitif ou conjugué', () => {
    assert.equal(typeFromTitle('Corriger la date de début'), 'fix');
    assert.equal(typeFromTitle('Corrige la version de trivy-action'), 'fix');
    assert.equal(typeFromTitle('Ajoute le système de notifications'), 'feature');
    assert.equal(typeFromTitle('Permettre de modifier une publication'), 'feature');
    assert.equal(typeFromTitle('Rendre le front responsive'), 'improvement');
    assert.equal(typeFromTitle('Documenter la configuration Meta'), 'docs');
    assert.equal(typeFromTitle('Migrer les tests vers Vitest'), 'tech');
    assert.equal(typeFromTitle('Durcir la connexion'), 'security');
    assert.equal(typeFromTitle('Corrections issues de la mise en service'), 'fix');
  });

  it('ne confond pas « répartir » avec « réparer »', () => {
    assert.equal(typeFromTitle('Réparer la diffusion'), 'fix');
    assert.equal(typeFromTitle('Répartit les diffusions dans une fenêtre'), 'improvement');
  });

  it('reconnaît les préfixes conventional commits', () => {
    assert.equal(typeFromTitle('fix(back): fix compiling problem'), 'fix');
    assert.equal(typeFromTitle('feat(front): migrate navbar'), 'feature');
    assert.equal(typeFromTitle('docs: ajouter CLAUDE.md'), 'docs');
    assert.equal(typeFromTitle('chore: trigger ci'), 'tech');
  });

  it('ne devine rien sur un titre sans verbe connu', () => {
    assert.equal(typeFromTitle('Page Campagnes'), null);
    assert.equal(typeFromTitle(''), null);
  });
});

describe('zonesFromFiles', () => {
  it('range chaque fichier dans sa zone', () => {
    assert.deepEqual(
      zonesFromFiles([
        'apps/front/src/main.ts',
        'apps/back/pom.xml',
        'apps/back/Dockerfile',
        '.github/workflows/ci.yml',
        'README.md',
      ]),
      ['back', 'front', 'infra'],
    );
  });

  it('ne pose aucune zone pour de la documentation seule', () => {
    assert.deepEqual(zonesFromFiles(['docs/gitflow.md']), []);
  });
});

describe('labelsFor', () => {
  it('pose le type et la zone d’une PR ordinaire', () => {
    assert.deepEqual(labelsFor(pr()).add, ['front', 'nouveauté']);
  });

  it('range en documentation une PR qui ne touche que des .md, quel que soit son verbe', () => {
    const result = labelsFor(pr({ title: 'Ajouter le jalon v1.0 à la roadmap', files: ['README.md'] }));
    assert.deepEqual(result.add, ['documentation']);
  });

  it('range en technique une PR qui ne touche que l’outillage', () => {
    const result = labelsFor(pr({ title: 'Workflow de déploiement de la production',
      files: ['.github/workflows/deploy-prod.yml', 'docs/deploiement-prod.md'] }));
    assert.deepEqual(result.add, ['infra', 'technique']);
  });

  it('garde une correction en correction, même sur de l’outillage', () => {
    const result = labelsFor(pr({ title: 'Corrige la version de trivy-action',
      files: ['.github/workflows/docker-ci.yml'] }));
    assert.deepEqual(result.add, ['correction', 'infra']);
  });

  it('range une PR sans verbe reconnu en nouveauté', () => {
    assert.deepEqual(labelsFor(pr({ title: 'Page Campagnes' })).add, ['front', 'nouveauté']);
  });

  it('range les PR de Dependabot en dépendances', () => {
    const result = labelsFor(pr({ title: 'front: bump vitest from 4.1 to 4.2', author: 'dependabot[bot]',
      files: ['apps/front/package.json'] }));
    assert.deepEqual(result.add, ['dependencies', 'front']);
  });

  it('laisse en place un type posé à la main', () => {
    const result = labelsFor(pr({ title: 'Ajouter une page', labels: ['correction'] }));
    assert.deepEqual(result.add, ['front']);
  });

  it('exclut des notes la PR qui publie develop dans main', () => {
    const result = labelsFor(pr({ title: 'Publier la v1.0.0 : develop vers main',
      baseRef: 'main', headRef: 'develop' }));
    assert.deepEqual(result.add, ['front', EXCLUDED_LABEL]);
  });

  it('ne donne pas de type à une PR exclue à la main', () => {
    assert.deepEqual(labelsFor(pr({ labels: [EXCLUDED_LABEL] })).add, ['front']);
  });

  it('ne repropose jamais un label déjà présent', () => {
    assert.deepEqual(labelsFor(pr({ labels: ['front', 'nouveauté'] })).add, []);
  });
});
