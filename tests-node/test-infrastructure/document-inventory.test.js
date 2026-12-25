import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDocument, collectDocumentReferences, createDocumentInventory } from '../../scripts/audit-document-inventory.js';

test('資料の責務と正本を分類し、未分類を完了扱いにしない', () => {
  assert.deepEqual(classifyDocument('docs/DEVELOPMENT_EXECUTION_HISTORY.md'), {
    responsibility: '実施履歴', canonical: 'docs/DEVELOPMENT_EXECUTION_HISTORY.md', machineReadable: false,
  });
  assert.equal(classifyDocument('docs/CORE_RELIABILITY_PLAN.md'), null);
  assert.equal(classifyDocument('docs/REQUIREMENTS.md').canonical, 'docs/REQUIREMENTS.md');
  assert.equal(classifyDocument('docs/new-unknown.md'), null);
  assert.equal(classifyDocument('docs/UI_DESIGN_AUDIT.json').machineReadable, true);
  assert.deepEqual(classifyDocument('.agents/skills/ataraxia-gui/references/gui-rules.md'), {
    responsibility: 'スキル参照', canonical: '.agents/skills/ataraxia-gui/SKILL.md', machineReadable: false,
  });
  assert.equal(classifyDocument('.agents/skills/ataraxia-gui/SKILL.md').responsibility, 'スキル指示');
});

test('相対リンクと明示パスの参照を正規化し、重複資料を抽出する', () => {
  assert.deepEqual(collectDocumentReferences('docs/a.md', '[仕様](./SPECIFICATION.md#section) `docs/REQUIREMENTS.md`'),
    ['docs/REQUIREMENTS.md', 'docs/SPECIFICATION.md']);
  const entries = [
    { path: 'docs/REQUIREMENTS.md', content: '# 要求\n本文', tracked: true, modifiedAt: '2026-01-01T00:00:00.000Z' },
    { path: 'docs/SPECIFICATION.md', content: '# 要求\n本文', tracked: false, modifiedAt: '2026-01-02T00:00:00.000Z' },
    { path: 'docs/new-unknown.md', content: '[要求](REQUIREMENTS.md)', tracked: false, modifiedAt: '2026-01-03T00:00:00.000Z' },
  ];
  const report = createDocumentInventory(entries);
  assert.deepEqual(report.unclassified, ['docs/new-unknown.md']);
  const requirements = report.documents.find((document) => document.path === 'docs/REQUIREMENTS.md');
  assert.deepEqual(requirements.duplicateCandidates, ['docs/SPECIFICATION.md']);
  assert.deepEqual(requirements.referencedBy, ['docs/new-unknown.md']);
  assert.equal(report.documents.find((document) => document.path === 'docs/SPECIFICATION.md').tracked, false);
});
