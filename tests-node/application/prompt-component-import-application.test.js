import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { createPromptComponentImportApplication } from '../../src/application/prompt-component-import-application.js';

const createApplication = (ports) => createPromptComponentImportApplication({ hashText: hashUtf8Sha256, ...ports });

const preset = JSON.stringify({
  prompts: [{ identifier: 'custom', name: 'Custom', role: 'system', content: 'Use evidence.' }],
  prompt_order: [{ character_id: 100000, order: [{ identifier: 'custom', enabled: true }] }],
});
const existing = [{ id: 'prior', name: 'Prior', content: 'Existing instruction.', order: 0, enabled: true, roles: ['researcher'] }];

test('プロンプト部品の直接編集は両scopeで読戻し、変更競合と不正JSON内容を保存前に拒否する', async () => {
  let stored = structuredClone(existing);
  let writes = 0;
  const application = createApplication({
    getAvailableRoleIds: async () => ['researcher'],
    getPromptComponents: async () => stored,
    savePromptComponents: async (_scope, _target, components) => {
      writes += 1; stored = structuredClone(components); return { component_count: stored.length };
    },
  });
  for (const [scope, target] of [['project', 'ProjectA'], ['session', { projectName: 'ProjectA', sessionId: 'session-1' }]]) {
    const edit = await application.prepareEdit({ scope, target });
    assert.deepEqual(edit.components, stored);
    await assert.rejects(application.saveReviewed({ scope, target, catalogFingerprint: edit.catalog_fingerprint,
      components: [{ ...stored[0], roles: ['core'] }] }), { code: 'PROMPT_COMPONENTS_INVALID' });
    const changed = [{ ...stored[0], content: `${scope} edited` }];
    await application.saveReviewed({ scope, target, catalogFingerprint: edit.catalog_fingerprint, components: changed });
    await assert.rejects(application.saveReviewed({ scope, target, catalogFingerprint: edit.catalog_fingerprint,
      components: changed }), { code: 'PROMPT_COMPONENTS_STALE' });
  }
  assert.equal(writes, 2);
  await assert.rejects(application.prepareEdit({ scope: 'session', target: 'invalid' }), { code: 'PROMPT_PRESET_TARGET_INVALID' });
});

test('既存部品とpresetを統合し、review承認後だけ指定scopeへ保存する', async () => {
  const calls = [];
  const application = createApplication({
    getAvailableRoleIds: async (scope, target) => { calls.push(['roles', scope, target]); return ['researcher', 'reporter']; },
    getPromptComponents: async (scope, target) => { calls.push(['read', scope, target]); return existing; },
    reviewComponents: async (scope, target, components, ignoredEntries) => {
      calls.push(['review', scope, target, components.length, ignoredEntries.length]); return components;
    },
    savePromptComponents: async (scope, target, components) => {
      calls.push(['save', scope, target, components.length]); return { component_count: components.length };
    },
  });
  assert.deepEqual(await application.importPreset({ scope: 'project', target: 'ProjectA', content: preset }), {
    status: 'saved', imported_count: 1, component_count: 2, ignored_entries: [],
  });
  assert.deepEqual(calls, [
    ['roles', 'project', 'ProjectA'], ['read', 'project', 'ProjectA'], ['review', 'project', 'ProjectA', 2, 0],
    ['roles', 'project', 'ProjectA'], ['read', 'project', 'ProjectA'], ['save', 'project', 'ProjectA', 2],
  ]);
});

test('空取込と取消は保存せず、reviewが返す不正roleも保存前に拒否する', async () => {
  let writes = 0;
  let reviewResult = null;
  const application = createApplication({
    getAvailableRoleIds: async () => ['researcher'],
    getPromptComponents: async () => existing,
    reviewComponents: async () => reviewResult,
    savePromptComponents: async () => { writes += 1; return { component_count: 1 }; },
  });
  const empty = JSON.stringify({ prompts: [{ identifier: 'main', role: 'system' }], prompt_order: [
    { character_id: 100000, order: [{ identifier: 'main', enabled: true }] },
  ] });
  const target = { projectName: 'ProjectA', sessionId: 'session-1' };
  assert.deepEqual(await application.importPreset({ scope: 'session', target, content: empty }), {
    status: 'empty', imported_count: 0, component_count: 1, ignored_entries: ['main (reserved SillyTavern prompt)'],
  });
  assert.equal((await application.importPreset({ scope: 'session', target, content: preset })).status, 'cancelled');
  reviewResult = [{ ...existing[0], roles: ['core'] }];
  await assert.rejects(application.importPreset({ scope: 'session', target, content: preset }), { code: 'PROMPT_COMPONENTS_INVALID' });
  assert.equal(writes, 0);
});

test('previewは保存せず、save時にcatalog fingerprintを再検査する', async () => {
  let stored = structuredClone(existing);
  let writes = 0;
  const application = createApplication({
    getAvailableRoleIds: async () => ['researcher'],
    getPromptComponents: async () => stored,
    savePromptComponents: async (_scope, _target, components) => {
      writes += 1;
      stored = structuredClone(components);
      return { component_count: stored.length };
    },
  });
  const preview = await application.prepareImport({ scope: 'project', target: 'ProjectA', content: preset });
  assert.equal(preview.status, 'preview');
  assert.equal(preview.components.length, 2);
  assert.equal(writes, 0);
  stored = [...stored, { ...existing[0], id: 'changed' }];
  await assert.rejects(application.saveReviewed({ scope: 'project', target: 'ProjectA',
    catalogFingerprint: preview.catalog_fingerprint, components: preview.components }), { code: 'PROMPT_COMPONENTS_STALE' });
  assert.equal(writes, 0);
  const fresh = await application.prepareImport({ scope: 'project', target: 'ProjectA', content: preset });
  const saved = await application.saveReviewed({ scope: 'project', target: 'ProjectA',
    catalogFingerprint: fresh.catalog_fingerprint, components: fresh.components });
  assert.deepEqual(saved, { status: 'saved', component_count: 3 });
  assert.equal(writes, 1);
});

test('同じSillyTavern識別子を再取込したとき既存部品を更新し重複を作らない', async () => {
  const previousImport = { id: 'st-custom', name: 'Custom', content: 'Old imported instruction.',
    order: 1, enabled: false, roles: ['researcher'] };
  const application = createApplication({
    getAvailableRoleIds: async () => ['researcher', 'reporter'],
    getPromptComponents: async () => [...existing, previousImport],
    savePromptComponents: async (_scope, _target, components) => ({ component_count: components.length }),
  });
  const preview = await application.prepareImport({ scope: 'project', target: 'ProjectA', content: preset });
  assert.equal(preview.status, 'preview');
  assert.equal(preview.components.length, 2);
  assert.equal(preview.components.filter((component) => component.id === 'st-custom').length, 1);
  assert.equal(preview.components.find((component) => component.id === 'st-custom').content, 'Use evidence.');
  assert.equal(preview.components.find((component) => component.id === 'st-custom').enabled, true);
});

test('Prompt import Application requires SHA-256 Port and contains no Node crypto import', () => {
  const ports = { getAvailableRoleIds: async () => ['researcher'], getPromptComponents: async () => [], savePromptComponents: async () => ({ component_count: 0 }) };
  assert.throws(() => createPromptComponentImportApplication(ports), /SHA-256 port/i);
  const source = readFileSync(new URL('../../src/application/prompt-component-import-application.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /node:crypto/u);
});
