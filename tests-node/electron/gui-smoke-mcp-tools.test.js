import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectMcpToolApproval } from '../../src/electron/gui-smoke-mcp-tools.js';

test('MCPツールの承認・取消・失敗・切替は表示版と非表示版で共有する', async () => {
  assert.equal(typeof inspectMcpToolApproval, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectMcpToolApproval\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.mcpToolApproval\?\.passed/u);
});
