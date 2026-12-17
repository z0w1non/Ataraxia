import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectMcpResourcePrompt } from '../../src/electron/gui-smoke-mcp-resources.js';

test('MCP資源とプロンプトの操作は表示・非表示で共有し失敗を拒否する', async () => {
  assert.equal(typeof inspectMcpResourcePrompt, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectMcpResourcePrompt\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.mcpResourcePrompt\?\.passed/u);
});
