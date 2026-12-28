import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Electron実行構成は実ロール契約と表示言語を旧セッション移行へ渡す', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const runtime = source.match(/createAgentWorkflowRuntime\(\{([\s\S]*?)\n  \}\);/u)?.[1];
  assert.ok(runtime);
  assert.match(runtime, /sessionTaskRoleDefinitions:\s*createSessionTaskRoleDefinitions\(\{\s*roleContracts,\s*locale:\s*interfaceLocale\s*\}\)/u);
  assert.match(source, /import \{ createSessionTaskRoleDefinitions(?:,\s*\w+)* \} from '\.\.\/application\/session-task-template\.js'/u);
});
