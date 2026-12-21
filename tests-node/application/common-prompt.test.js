import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromptVersionApplication } from '../../src/application/prompt-version-application.js';

test('共通プロンプトは対象だけを更新し不正な内容を拒否する', async () => {
  let metadata = { common_prompt: '旧', prompt_components: [{ id: 'keep' }], other: 1 };
  const app = createPromptVersionApplication({ loadTarget: async () => structuredClone(metadata),
    mutateTarget: async (_scope, _project, _session, mutate) => { metadata = mutate(metadata); } });
  const target = { scope: 'session', projectName: 'Project', sessionId: 'session' };
  assert.equal(await app.getCommon(target), '旧');
  await app.setCommon({ ...target, text: '新' });
  assert.deepEqual(metadata, { common_prompt: '新', prompt_components: [{ id: 'keep' }], other: 1 });
  await assert.rejects(app.setCommon({ ...target, text: 'a'.repeat(65537) }));
  await assert.rejects(app.setCommon({ ...target, text: 42 }));
  assert.equal(metadata.common_prompt, '新');
});
