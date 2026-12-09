import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const rendererPath = new URL('../../src/electron/project-ui.js', import.meta.url);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

function element(tagName = 'div') {
  return {
    tagName: tagName.toUpperCase(), open: false,
    children: [], dataset: {}, attributes: {},
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = [...children]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener() {},
    closest() { return { querySelector: () => this.archivedList }; },
    archivedList: { children: [], replaceChildren(...children) { this.children = [...children]; } },
  };
}

async function createRendererHarness() {
  const source = await readFile(rendererPath, 'utf8');
  const refreshFunction = source.match(/async function refreshSessions\(projectName, list\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(refreshFunction, '実RendererのProject Session一覧更新関数を読み取れること');
  const pending = [];
  const list = element();
  const sandbox = {
    window: { ataraxia: { sessions: { list: () => {
      const request = deferred(); pending.push(request); return request.promise;
    } } } },
    document: { createElement: (tagName) => element(tagName) },
    list,
    selectedSession: null,
    translate: (value) => value,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
    selectSession() {},
    saveSessionClassification() {},
    applyProjectSessionFilter() {},
    setSessionWorkflowIndicator() {},
    isSessionWorkflowActive() { return false; },
    sessionListRefreshRevisions: new WeakMap(),
  };
  vm.runInNewContext(`${refreshFunction}\nglobalThis.refreshSessions = refreshSessions;`, sandbox);
  return { refresh: sandbox.refreshSessions, pending, list };
}

function session(id, title) {
  return [{ id, title, pinned: false, unread: false, tags: [], status: '', priority: '' }];
}

test('遅れて完了した古いProject Session一覧更新は現在の行を巻き戻さない', async () => {
  const harness = await createRendererHarness();
  const older = harness.refresh('Project', harness.list);
  const newer = harness.refresh('Project', harness.list);
  harness.pending[1].resolve(session('new', '新しいSession'));
  await newer;
  harness.pending[0].resolve(session('old', '古いSession'));
  await older;
  assert.equal(harness.list.children[0].children[0].dataset.sessionId, 'new');
  assert.equal(harness.list.children[0].children[0].children[0].textContent, '新しいSession');
});

test('古いProject Session一覧取得の失敗を最新DOMへ反映しない', async () => {
  const harness = await createRendererHarness();
  const older = harness.refresh('Project', harness.list);
  const newer = harness.refresh('Project', harness.list);
  harness.pending[1].resolve(session('new', '新しいSession'));
  await newer;
  harness.pending[0].reject(new Error('synthetic old request failure'));
  await assert.doesNotReject(older);
  assert.equal(harness.list.children[0].children[0].dataset.sessionId, 'new');
});

test('頻繁なSession選択は常時表示し、状態と優先度は閉じた操作Disclosureにまとめる', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Project', harness.list);
  harness.pending[0].resolve(session('session-1', '対象Session'));
  await refresh;

  const row = harness.list.children[0];
  assert.equal(row.children.length, 2, '一覧行はSession選択と操作Disclosureだけを常時表示する');
  const [selectButton, actions] = row.children;
  assert.equal(selectButton.dataset.sessionSelect, 'session-1');
  assert.equal(actions.tagName, 'DETAILS');
  assert.equal(actions.open, false, '管理操作は初期状態で閉じる');
  const controls = actions.children[1];
  const classificationLabels = controls.children.filter((child) =>
    child.className === 'session-classification-control');
  assert.equal(classificationLabels.length, 2, '状態と優先度の両方を操作内で利用できる');
  assert.equal(classificationLabels[0].children[0].dataset.sessionStatus, 'session-1');
  assert.equal(classificationLabels[1].children[0].dataset.sessionPriority, 'session-1');
});
