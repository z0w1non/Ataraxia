import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const refreshSource = source.match(/async function refreshCommandApprovals\(expectedSelectionRevision = sessionSelectionRevision, targetSession = selectedSession\) \{[\s\S]*?\n\}/u)?.[0];
const loadingSource = source.match(/function showCommandApprovalLoading\(\) \{[\s\S]*?\n\}/u)?.[0];
assert.ok(refreshSource, '実Rendererのコマンド承認更新関数を抽出できること');
assert.ok(loadingSource, '実Rendererのコマンド承認読み込み表示を抽出できること');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

function createHarness() {
  const pending = [];
  const legend = { tagName: 'legend' };
  const commandApprovalList = {
    disabled: false, dataset: {}, children: [legend, { id: 'stale-command' }], attributes: new Map(),
    querySelector: () => legend,
    querySelectorAll: () => [],
    replaceChildren(...children) { this.children = children; },
    append(child) { this.children.push(child); },
    setAttribute(name, value) { this.attributes.set(name, value); },
    getAttribute(name) { return this.attributes.get(name) ?? null; },
  };
  const commandApprovalSave = { disabled: false };
  const commandApprovalStatus = { textContent: '' };
  const sandbox = {
    sessionSelectionRevision: 1,
    commandApprovalRefreshRevision: 0,
    commandApprovalTarget: undefined,
    selectedSession: { projectName: 'Project', id: 'session' },
    commandApprovalSection: { hidden: false }, commandApprovalList, commandApprovalSave, commandApprovalStatus,
    commandApprovalOptions: {}, reactRuntime: { CheckboxRows: {}, createElement: (_type, props) => props },
    setPersistentOperationFeedback(status, message) { status.textContent = message; },
    renderReactElements(_target, elements) {
      commandApprovalList.children = [legend, ...(elements[0]?.rows ?? []).map((row) => ({
        children: [{ checked: row.checked, value: row.id }, { textContent: row.description }],
      }))];
    },
    isSessionWorkflowActive: () => false,
    translate: (text) => text,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
    document: { createElement: (tagName) => ({ tagName, dataset: {}, children: [], classList: { add() {} }, append(...children) { this.children.push(...children); } }) },
    createUiControlElement: (documentRef, tagName) => { const element = documentRef.createElement(tagName); element.classList.add(`ui-${tagName}`); return element; },
    window: { ataraxia: { sessions: { getCommandApprovals: () => { const item = deferred(); pending.push(item); return item.promise; } } } },
  };
  vm.runInNewContext(`${loadingSource}\n${refreshSource}\nglobalThis.refresh = refreshCommandApprovals;`, sandbox);
  return { sandbox, pending, commandApprovalList, commandApprovalSave, commandApprovalStatus, legend };
}

test('承認読込中は古い選択肢を編集不能にし、後発取得の結果だけを表示する', async () => {
  const harness = createHarness();
  const earlier = harness.sandbox.refresh();
  assert.equal(harness.commandApprovalList.disabled, true);
  assert.equal(harness.commandApprovalSave.disabled, true);
  assert.equal(harness.commandApprovalList.getAttribute('aria-busy'), 'true');
  assert.equal(harness.commandApprovalList.children.length, 1);
  assert.equal(harness.commandApprovalList.children[0], harness.legend);
  assert.equal(harness.commandApprovalStatus.textContent, 'コマンド承認を読み込んでいます。');

  const latest = harness.sandbox.refresh();
  harness.pending[1].resolve({ commands: [{ id: 'new-command', executable: 'new.exe', arguments_regex: '.*' }], approved_ids: ['new-command'], approval_stale: false });
  await latest;
  assert.equal(harness.commandApprovalStatus.textContent, '選択したコマンドだけをこのセッションで実行できます。');
  assert.equal(harness.commandApprovalList.children.length, 2, '最新コマンド一覧を反映してください');
  assert.match(harness.commandApprovalList.children[1].children[1].textContent, /^new-command/u);
  harness.pending[0].resolve({ commands: [{ id: 'old-command', executable: 'old.exe', arguments_regex: '.*' }], approved_ids: ['old-command'], approval_stale: false });
  await earlier;

  assert.equal(harness.commandApprovalList.children.length, 2);
  assert.match(harness.commandApprovalList.children[1].children[1].textContent, /^new-command/u);
  assert.equal(harness.commandApprovalList.children[1].children[0].checked, true);
  assert.equal(harness.commandApprovalList.getAttribute('aria-busy'), 'false');
  assert.equal(harness.commandApprovalList.disabled, false);
  assert.equal(harness.commandApprovalSave.disabled, false);
});

test('承認の取得失敗後は古い選択肢を残さず、保存操作を無効にする', async () => {
  const harness = createHarness();
  const refresh = harness.sandbox.refresh();
  harness.pending[0].reject(new Error('synthetic command approval read failure'));
  await refresh;

  assert.equal(harness.commandApprovalList.children.length, 1);
  assert.equal(harness.commandApprovalList.children[0], harness.legend);
  assert.equal(harness.commandApprovalStatus.textContent, 'コマンド承認を読み込めませんでした。');
  assert.equal(harness.commandApprovalList.getAttribute('aria-busy'), 'false');
  assert.equal(harness.commandApprovalList.disabled, true);
  assert.equal(harness.commandApprovalSave.disabled, true);
});
