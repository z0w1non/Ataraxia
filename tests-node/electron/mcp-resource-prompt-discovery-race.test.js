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

function control(initial = {}) {
  return { disabled: false, textContent: '', value: '', open: true, children: [], ...initial,
    replaceChildren(...children) { this.children = children; },
    append(child) { this.children.push(child); } };
}

async function createDiscoveryHarness(kind) {
  const source = await readFile(sourceUrl, 'utf8');
  const isResource = kind === 'resource';
  const target = isResource ? 'resourceDiscover' : 'promptDiscover';
  const handler = source.match(new RegExp(`  ${target}\\.addEventListener\\('click', async \\(\\) => \\{[\\s\\S]*?\\n  \\}\\);`, 'u'))?.[0];
  assert.ok(handler, `実MCP Rendererの${kind}一覧取得handlerを抽出できること`);
  const request = deferred();
  const listeners = {};
  const select = control({ value: 'alpha' });
  const sandbox = {
    options: { update(select, rows) { select.children = rows; } },
    select,
    servers: [{ id: 'alpha', name: 'Alpha' }, { id: 'beta', name: 'Beta' }],
    translate: (value) => value,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
    crypto: { randomUUID: () => 'request-1' },
    document: { createElement: () => control() },
    bridge: { mcpServers: {
      discoverResources: () => request.promise,
      discoverPrompts: () => request.promise,
      cancelToolCall: async () => {},
    } },
    cancelResourceOperation() {},
    cancelPromptOperation() {},
    clearResourceResult() {},
    clearPromptResult() {},
    renderResourceSelection() {},
    renderPromptSelection() {},
    selectedResourceDescriptor: () => null,
    updateResourceSelection() {},
    resourceOperationId: null,
    discoveredServerId: '',
    resourceEntries: [],
    resourceOperationServerId: '',
    resourceDialog: control({ open: true }),
    resourceFields: control(),
    resourceFieldsView: undefined,
    resourceSelect: control(),
    resourceDiscover: control(),
    resourceRead: control(),
    resourceUri: control(),
    resourceStatus: control(),
    promptOperationId: null,
    promptOperationServerId: '',
    promptServerId: '',
    promptEntries: [],
    promptDialog: control({ open: true }),
    promptSelect: control(),
    promptDiscover: control(),
    promptSchema: control(),
    promptArguments: control({ value: '{}' }),
    promptStatus: control(),
  };
  const context = { ...sandbox, listeners };
  context[target].addEventListener = (name, callback) => { listeners[name] = callback; };
  vm.runInNewContext(handler, context);
  return { run: listeners.click, request, select, context };
}

test('Server変更handlerはResourcesとPromptsの進行中要求を取り消して古い一覧を捨てる', async () => {
  const source = await readFile(sourceUrl, 'utf8');
  const handlers = [...source.matchAll(/select\.addEventListener\('change',\s*\(\)\s*=>\s*\{([\s\S]*?)\}\);/gu)]
    .map((match) => match[1]);
  assert.ok(handlers.some((handler) => /resourceOperationServerId\s*!==\s*select\.value/u.test(handler)
    && /cancelResourceOperation\(\)/u.test(handler) && /discoveredServerId\s*=\s*''/u.test(handler)),
  'Resource一覧の取得中も、取得完了後もServer変更時に破棄する');
  assert.ok(handlers.some((handler) => /promptOperationServerId\s*!==\s*select\.value/u.test(handler)
    && /cancelPromptOperation\(\)/u.test(handler) && /promptServerId\s*=\s*''/u.test(handler)),
  'Prompt一覧の取得中も、取得完了後もServer変更時に破棄する');
});

for (const kind of ['resource', 'prompt']) {
  test(`再open後に遅れて届いたMCP ${kind} dialog close eventは新しい操作を破棄しない`, async () => {
    const source = await readFile(sourceUrl, 'utf8');
    const dialogName = kind === 'resource' ? 'resourceDialog' : 'promptDialog';
    const cancelName = kind === 'resource' ? 'cancelResourceOperation' : 'cancelPromptOperation';
    const clearName = kind === 'resource' ? 'clearResourceResult' : 'clearPromptResult';
    const nextControl = kind === 'resource' ? 'resourceInsert' : 'promptInsert';
    const listenerStart = source.indexOf(`${dialogName}.addEventListener('close',`);
    const listenerEnd = source.indexOf(`\n  ${nextControl}.addEventListener`, listenerStart);
    const listener = listenerStart >= 0 && listenerEnd > listenerStart
      ? source.slice(listenerStart, listenerEnd).match(/addEventListener\('close',\s*\(\)\s*=>\s*\{([\s\S]*)\}\);\s*$/u)
      : null;
    assert.ok(listener, `${kind} close event listener must be present`);
    const calls = [];
    const dialog = { open: true };
    const callback = vm.runInNewContext(`() => {${listener[1]}}`, {
      [dialogName]: dialog,
      promptDiscover: control(),
      resourceRestoreFocusOnClose: false,
      promptRestoreFocusOnClose: false,
      requestAnimationFrame(callback) { callback(); },
      resourceOpen: control(),
      promptOpen: control(),
      [cancelName]: () => calls.push('cancel'),
      [clearName]: () => calls.push('clear'),
    });
    callback();
    assert.deepEqual(calls, [], 'A queued close event from the old modal instance must not cancel or clear the reopened dialog.');
  });
}

test('MCP resource/prompt Closeはclose event後に起動buttonへfocusを戻す', async () => {
  const source = await readFile(sourceUrl, 'utf8');
  assert.match(source, /import\s*\{\s*connectDialogFocusReturn\s*\}\s*from\s*'\.\/dialog-focus-return\.js'/u);
  assert.match(source, /connectDialogFocusReturn\(resourceDialog,\s*\(\)\s*=>\s*resourceOpen\)/u);
  assert.match(source, /connectDialogFocusReturn\(promptDialog,\s*\(\)\s*=>\s*promptOpen\)/u);
  assert.doesNotMatch(source, /resourceOpen\.focus\(\)|promptOpen\.focus\(\)/u,
    'native close restoration must be coordinated by the shared dialog focus adapter');
});

for (const kind of ['resource', 'prompt']) {
  test(`Server切替後に完了した古いMCP ${kind}一覧を現在の選択先へ表示しない`, async () => {
    const harness = await createDiscoveryHarness(kind);
    const discovery = harness.run();
    harness.select.value = 'beta';
    harness.request.resolve(kind === 'resource'
      ? { resources: [{ name: 'alpha-only', title: 'Alpha only', uri: 'file:///alpha' }], templates: [] }
      : [{ name: 'alpha-only', title: 'Alpha only', inputSchema: { type: 'object' } }]);
    await discovery;

    assert.equal(kind === 'resource' ? harness.context.discoveredServerId : harness.context.promptServerId, '');
    assert.equal(kind === 'resource' ? harness.context.resourceEntries.length : harness.context.promptEntries.length, 0);
  });
}
