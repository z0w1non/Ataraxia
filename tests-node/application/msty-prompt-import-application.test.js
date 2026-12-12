import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { createMstyPromptImportApplication } from '../../src/application/msty-prompt-import-application.js';

const roles = ['researcher'];
const incoming = [{ relative_path: 'Research/system.md', content: 'Use evidence.' },
  { relative_path: 'Research/user.md', content: 'Answer {{request}}' },
  { relative_path: 'Research/refinement.md', content: 'Review claims.' }];

test('Msty previewは既存catalogを保持し、確認save時に三catalogを一度で保存する', async () => {
  let catalog = { prompt_components: [{ id: 'keep', name: 'Keep', content: 'Keep this.', order: 0, enabled: true, roles }],
    quick_requests: [{ id: 'keep', name: 'Keep', request: 'Keep request' }],
    response_refinements: [{ id: 'keep', name: 'Keep', prompt: 'Keep refinement' }] };
  let saves = 0;
  const app = createMstyPromptImportApplication({ hashText: hashUtf8Sha256, getAvailableRoleIds: async () => roles,
    getCatalog: async () => structuredClone(catalog), readFiles: async () => incoming,
    saveCatalog: async (_target, next) => { saves += 1; catalog = structuredClone(next); return { counts: [next.prompt_components.length, next.quick_requests.length, next.response_refinements.length] }; } });
  const preview = await app.prepareImport({ projectName: 'ProjectA' });
  assert.equal(preview.status, 'preview');
  assert.deepEqual(preview.catalog.prompt_components.map((x) => x.id), ['keep', preview.imported.prompt_components[0].id]);
  assert.equal(saves, 0);
  const reviewed = structuredClone(preview.catalog);
  reviewed.quick_requests[1].name = '  Imported request  ';
  reviewed.quick_requests[1].extra = 'discarded';
  const result = await app.saveReviewed({ projectName: 'ProjectA', fingerprint: preview.fingerprint, catalog: reviewed });
  assert.deepEqual(result, { status: 'saved', counts: [2, 2, 2], quick_requests: catalog.quick_requests });
  assert.equal(result.quick_requests[1].name, 'Imported request', 'Rendererへ返すQuick Requestは検証・正規化後の保存データであること');
  assert.equal(Object.hasOwn(result.quick_requests[1], 'extra'), false, '未定義フィールドをPicker cacheへ返さないこと');
  assert.equal(saves, 1);
});

test('取消、空取込、preview後catalog変更では一切保存しない', async () => {
  let catalog = { prompt_components: [], quick_requests: [], response_refinements: [] }; let saves = 0;
  const app = createMstyPromptImportApplication({ hashText: hashUtf8Sha256, getAvailableRoleIds: async () => roles,
    getCatalog: async () => structuredClone(catalog), readFiles: async () => incoming,
    saveCatalog: async () => { saves += 1; return { counts: [0, 0, 0] }; } });
  const cancelled = await app.importWithReview({ projectName: 'ProjectA', review: async () => null });
  assert.equal(cancelled.status, 'cancelled'); assert.equal(saves, 0);
  const preview = await app.prepareImport({ projectName: 'ProjectA' });
  catalog = { ...catalog, quick_requests: [{ id: 'new', name: 'Changed', request: 'x' }] };
  await assert.rejects(app.saveReviewed({ projectName: 'ProjectA', fingerprint: preview.fingerprint, catalog: preview.catalog }), { code: 'MSTY_PROMPT_CATALOG_STALE' });
  assert.equal(saves, 0);
});

test('Msty import Application requires a SHA-256 port and has no Node crypto dependency', () => {
  const ports = { getAvailableRoleIds: async () => roles, getCatalog: async () => ({}),
    readFiles: async () => [], saveCatalog: async () => ({}) };
  assert.throws(() => createMstyPromptImportApplication(ports), /SHA-256 port/i);
  const source = readFileSync(new URL('../../src/application/msty-prompt-import-application.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/u);
});
