import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const sourceUrl = new URL('../../src/electron/mcp-ui.js', import.meta.url);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

async function createToolCatalogHarness() {
  const source = await readFile(sourceUrl, 'utf8');
  const handler = source.match(/  discover\.addEventListener\('click', async \(\) => \{[\s\S]*?\n  \}\);/u)?.[0];
  assert.ok(handler, '実MCP Rendererのtools/list操作handlerを抽出できること');
  const requests = [];
  const listeners = {};
  const select = { value: 'alpha' };
  const toolSelect = {
    children: [], disabled: false,
    replaceChildren(...children) { this.children = children; },
    append(child) { this.children.push(child); },
  };
  const result = { textContent: '' };
  const status = { textContent: '' };
  const sandbox = {
    options: { update(select, rows) { select.children = rows; } },
    discover: { addEventListener(name, callback) { listeners[name] = callback; } },
    select,
    toolSelect,
    toolReview: { disabled: false },
    advertisedTools: [],
    advertisedToolsServerId: '',
    toolDiscoveryRevision: 0,
    result,
    status,
    translate: (value) => value,
    renderServers() {},
    document: { createElement: () => ({}) },
    bridge: { mcpServers: { discoverTools: (serverId) => {
      const request = deferred();
      requests.push({ serverId, ...request });
      return request.promise;
    } } },
  };
  vm.runInNewContext(handler, sandbox);
  return { click: listeners.click, listeners, requests, select, toolSelect, result, status, sandbox };
}

test('Server切替後に完了した古いtools/list結果を切替先のカタログとして表示しない', async () => {
  const harness = await createToolCatalogHarness();
  const discovery = harness.click();
  harness.select.value = 'beta';
  harness.requests[0].resolve([{ name: 'alpha-only', title: 'Alpha only' }]);
  await discovery;

  assert.notEqual(harness.sandbox.advertisedToolsServerId, 'beta');
  assert.equal(harness.sandbox.advertisedTools.length, 0);
  assert.equal(harness.result.textContent, '');
  assert.equal(harness.toolSelect.children.length, 0);
});

test('Server選択を変えたら既存のtools/list結果を表示から外す', async () => {
  const source = await readFile(sourceUrl, 'utf8');
  const changeHandlers = [...source.matchAll(/select\.addEventListener\('change',\s*\(\)\s*=>\s*\{([\s\S]*?)\}\);/gu)]
    .map((match) => match[1]);
  assert.ok(changeHandlers.some((handler) => /advertisedTools\s*=\s*\[\]/u.test(handler)
    && /options\.update\(toolSelect,\s*\[\]\)/u.test(handler) && /result\.textContent\s*=\s*translate\(''\)/u.test(handler)),
    'Server変更時に旧tools一覧と結果表示を破棄してください');
  assert.ok(changeHandlers.some((handler) => /toolDiscoveryRevision\s*\+=\s*1/u.test(handler)),
    '実行中tools/list要求もServer切替で無効化してください');
});
