import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptVersionApplication } from '../../src/application/prompt-version-application.js';

const metadata = { common_prompt: 'Current', prompt_components: [], marker: 'kept' };

test('lists and saves named versions through the target ports without storing derived state', async () => {
  let value = structuredClone(metadata);
  const calls = [];
  const application = createPromptVersionApplication({
    async loadTarget(scope, target) { calls.push(['load', scope, target]); return structuredClone(value); },
    async mutateTarget(scope, target, sessionId, mutate) { calls.push(['save', scope, target, sessionId]); value = structuredClone(await mutate(structuredClone(value))); },
    now: () => '2026-02-03T04:05:06.000Z',
  });
  assert.deepEqual(await application.list({ scope: 'project', projectName: 'Demo' }), []);
  const saved = await application.save({ scope: 'project', projectName: 'Demo', name: 'Before' });
  assert.equal(saved.name, 'Before');
  assert.equal(value.prompt_versions[0].common_prompt, 'Current');
  assert.equal(value.marker, 'kept');
  assert.equal(calls.filter(([kind]) => kind === 'save').length, 1);
});

test('restores only the selected prompt snapshot and leaves storage unchanged on invalid requests', async () => {
  let value = { ...metadata, common_prompt: 'Changed', prompt_versions: [{ name: 'Saved', scope: 'session',
    created_at: '2026-02-03T04:05:06.000Z', common_prompt: 'Original', prompt_components: [] }] };
  let writes = 0;
  const application = createPromptVersionApplication({
    async loadTarget() { return structuredClone(value); },
    async mutateTarget(scope, target, sessionId, mutate) { const next = await mutate(structuredClone(value)); writes += 1; value = structuredClone(next); },
  });
  const restored = await application.restore({ scope: 'session', projectName: 'Demo', sessionId: 'session-1', name: 'saved' });
  assert.equal(value.common_prompt, 'Original');
  assert.equal(value.marker, 'kept');
  assert.equal(restored.name, 'saved');
  await assert.rejects(application.restore({ scope: 'session', projectName: 'Demo', sessionId: 'session-1', name: 'missing' }), { code: 'PROMPT_VERSIONS_INVALID' });
  assert.equal(writes, 1);
});

test('履歴取込は現在の内容を保持し、重複名と別の保存範囲を拒否する', async () => {
  let value = structuredClone(metadata);
  let writes = 0;
  const application = createPromptVersionApplication({
    async loadTarget() { return structuredClone(value); },
    async mutateTarget(scope, target, sessionId, mutate) { const next = await mutate(structuredClone(value)); writes++; value = next; },
  });
  const target = { scope: 'project', projectName: 'Demo' };
  const version = { name: 'Original', scope: 'project', created_at: '2026-02-03T04:05:06.000Z',
    common_prompt: 'Imported', prompt_components: [], extra: 'discarded' };
  const saved = await application.importVersion({ ...target, name: 'Imported', version });
  assert.equal(saved.name, 'Imported');
  assert.equal(saved.extra, undefined);
  assert.equal(value.common_prompt, 'Current');
  assert.equal(value.marker, 'kept');
  await assert.rejects(application.importVersion({ ...target, name: 'imported', version }), { code: 'PROMPT_VERSIONS_INVALID' });
  await assert.rejects(application.importVersion({ ...target, name: 'Other', version: { ...version, scope: 'session' } }));
  await assert.rejects(application.importVersion({ scope: 'session', projectName: 'Demo', sessionId: 's', name: 'Other', version }));
  assert.equal(writes, 1);
  value.prompt_versions = null;
  await assert.rejects(application.importVersion({ ...target, name: 'Other', version }), { code: 'PROMPT_VERSIONS_INVALID' });
  assert.equal(value.prompt_versions, null);
  assert.equal(writes, 1);
});
