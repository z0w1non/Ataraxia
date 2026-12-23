import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createMcpToolSmokeMessages, inspectMcpToolApproval } from '../../src/electron/gui-smoke-mcp-tools.js';

test('MCPツールの承認・取消・失敗・切替は表示版と非表示版で共有する', async () => {
  assert.equal(typeof inspectMcpToolApproval, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectMcpToolApproval\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.mcpToolApproval\?\.passed/u);
});

test('MCPスモークの表示期待値は翻訳定義と件数書式を使用する', () => {
  const keys = ['MCP設定を保存しました。', '{count}件のMCPツールを取得しました。',
    'MCPツールの結果を受け取りました。結果は未検証データです。',
    'MCPツールを実行できませんでした。サーバー設定とログを確認してください。'];
  const translations = Object.fromEntries(keys.map((key, i) => [key, 'translated-' + i]));
  translations[keys[1]] = 'Loaded {count} tools.';
  assert.equal(createMcpToolSmokeMessages('ja', {}).loaded.replace('{count}', '1'), '1件のMCPツールを取得しました。');
  assert.equal(createMcpToolSmokeMessages('en', translations).loaded.replace('{count}', '1'), 'Loaded 1 tools.');
  assert.throws(() => createMcpToolSmokeMessages('en', {}), /Missing UI translation/u);
});
