import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Electron実行構成は保存済みセッションのロール定義を移行しない', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const runtime = source.match(/createAgentWorkflowRuntime\(\{([\s\S]*?)\n  \}\);/u)?.[1];
  assert.ok(runtime);
  assert.doesNotMatch(runtime, /sessionTaskRoleDefinitions/u);
  assert.doesNotMatch(source, /createSessionTaskRoleDefinitions/u);
});
