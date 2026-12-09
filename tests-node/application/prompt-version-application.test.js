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
