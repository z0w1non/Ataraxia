import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inspectMcpResourcePrompt, createGuiSmokeExternalDataTemplates } from '../../src/electron/gui-smoke-mcp-resources.js';

test('MCP表示検査は翻訳済みテンプレートを呼出し元から受け取る', () => {
  const source = inspectMcpResourcePrompt.toString();
  assert.match(source, /externalDataTemplates/u);
  assert.doesNotMatch(source, /Unverified external data|【未検証の外部データ】|サーバー: 合成HTTP MCP|URI: ataraxia:/u);
});

test('MCP外部データの期待値は両言語の定義と欠落を照合する', async () => {
  const json = JSON.parse((await readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  const japanese = createGuiSmokeExternalDataTemplates('ja', {});
  const english = createGuiSmokeExternalDataTemplates('en', json);
  assert.equal(english.resource, json[japanese.resource]);
  assert.equal(english.prompt, json[japanese.prompt]);
  assert.throws(() => createGuiSmokeExternalDataTemplates('en', {}), /Missing UI translation/u);
  assert.ok(english.resource.includes('{2}') && english.prompt.includes('{3}'));
});

test('MCP資源とプロンプトの操作は表示・非表示で共有し失敗を拒否する', async () => {
  assert.equal(typeof inspectMcpResourcePrompt, 'function');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok([...main.matchAll(/inspectMcpResourcePrompt\.toString\(\)/gu)].length >= 2);
  assert.match(main, /!result\.mcpResourcePrompt\?\.passed/u);
});
