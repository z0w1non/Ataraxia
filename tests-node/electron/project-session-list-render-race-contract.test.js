import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { resolveSessionSubmenuPosition } from '../../src/electron/session-submenu-position.js';
import { getSessionBranchTree } from '../../src/domain/session-branch-navigation.js';

const rendererPath = new URL('../../src/electron/project-ui.js', import.meta.url);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

function element(tagName = 'div') {
  const listeners = new Map();
  const styleValues = new Map();
  const archivedList = { children: [], append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = [...children]; } };
  const archivedDialog = { open: false, querySelector(selector) {
    return selector === '[data-archived-session-list]' ? archivedList : null;
  } };
  return {
    tagName: tagName.toUpperCase(), open: false, classList: { add() {} },
    children: [], dataset: {}, attributes: {}, listeners, style: {
      set position(value) { styleValues.set('position', value); },
      set positionArea(value) { styleValues.set('position-area', value); },
      set left(value) { styleValues.set('left', value); },
      set top(value) { styleValues.set('top', value); },
      set visibility(value) { styleValues.set('visibility', value); },
      setProperty(name, value) { styleValues.set(name, value); },
      removeProperty(name) { styleValues.delete(name); },
      getPropertyValue(name) { return styleValues.get(name) ?? ''; },
    },
    showPopoverCalls: 0,
    focusCalls: 0,
    popoverOpen: false,
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = [...children]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    getAttribute(name) { return this.attributes[name] ?? null; },
    addEventListener(name, listener) { listeners.set(name, listener); },
    showPopover() { this.showPopoverCalls += 1; this.popoverOpen = true; },
    matches(selector) { return selector === ':popover-open' && this.popoverOpen; },
    getBoundingClientRect() { return { width: 240, height: 180 }; },
    focus() { this.focusCalls += 1; },
    closest() { return this.projectRow; },
    projectRow: { querySelector(selector) {
      if (selector === '[data-archived-session-list]') return archivedList;
      if (selector === '.archived-session-dialog') return this.archivedDialog;
      return null;
    }, archivedDialog, archivedList },
  };
}

async function createRendererHarness() {
  const source = await readFile(rendererPath, 'utf8');
  const refreshFunction = source.match(/async function refreshSessions\(projectName, list[\s\S]*?\) \{[\s\S]*?\n\}/u)?.[0];
  const createRowFunction = source.match(/function createSessionRow\(projectName, session, list[\s\S]*?\n\}/u)?.[0];
  assert.ok(refreshFunction, '実RendererのProject Session一覧更新関数を読み取れること');
  assert.ok(createRowFunction, '実RendererのSession行生成関数を読み取れること');
  const pending = [];
  const list = element();
  const sandbox = {
    innerWidth: 800,
    innerHeight: 600,
    window: { innerWidth: 800, innerHeight: 600, ataraxia: { sessions: { list: () => {
      const request = deferred(); pending.push(request); return request.promise;
    } } } },
    document: { createElement: (tagName) => element(tagName),
      getElementById: (id) => id.startsWith('archived-sessions-dialog-') ? list.projectRow.archivedDialog : null },
    createUiControlElement: (documentRef, tagName) => { const control = documentRef.createElement(tagName); control.classList.add(`ui-${tagName}`); return control; },
    list,
    selectedSession: null,
    localeData: { targetLocale: {} },
    resolveUiTranslationKeys: (_, keys) => keys,
    translate: (value) => value,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
    selectSession() {},
    saveSessionClassification() {},
    applyProjectSessionFilter() {},
    setSessionWorkflowIndicator() {},
    isSessionWorkflowActive() { return false; },
    resolveSessionSubmenuPosition,
    getSessionBranchTree,
    sessionListRefreshRevisions: new WeakMap(),
  };
  vm.runInNewContext(`${createRowFunction}\n${refreshFunction}\nglobalThis.refreshSessions = refreshSessions;`, sandbox);
  return { refresh: sandbox.refreshSessions, pending, list, archivedList: list.projectRow.archivedList };
}

function session(id, title) {
  return [{ id, title, pinned: false, unread: false, tags: [], status: '', priority: '' }];
}

async function createFilterHarness({ query = '', matches = [], projectSessions = { Alpha: ['a1', 'a2'], Empty: [], Beta: ['b1'] }, recentCount = 12 } = {}) {
  const source = await readFile(rendererPath, 'utf8');
  const filter = source.match(/async function applyProjectSessionFilter\([\s\S]*?\n\}/u)?.[0];
  assert.ok(filter, '実RendererのProject／Session検索処理を読み取れること');
  const searches = [];
  const createButton = (projectName, sessionId, isRecent = false) => {
    const row = { hidden: true };
    const button = { dataset: isRecent
      ? { projectName, recentSessionSelect: sessionId }
      : { projectName, sessionId }, closest: () => row };
    return { row, button };
  };
  const projectRows = Object.entries(projectSessions).map(([projectName, ids]) => {
    const entries = ids.map((id) => createButton(projectName, id));
    return { row: { dataset: { projectName }, hidden: true, querySelectorAll: () => entries.map(({ button }) => button) }, entries };
  });
  const recentEntries = Array.from({ length: recentCount }, (_, index) => createButton('Alpha', `recent-${index}`, true));
  const sandbox = {
    cancelSessionSearchInput() {}, searchRevision: 1,
    setSessionSearchResultsBusy() {},
    projectSessionSearch: { value: query },
    projectSessionSearchStatus: { textContent: '' },
    projectList: {}, recentSessionList: { querySelectorAll: () => recentEntries.map(({ button }) => button) },
    window: { ataraxia: { sessions: { async search(value) { searches.push(value); return matches; } } } },
    getProjectRows: () => projectRows.map(({ row }) => row),
    formatSessionSearchStatus: () => 'search results', localeData: { language: 'ja' },
    translate: (value) => value,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
  };
  vm.runInNewContext(`${filter}\nglobalThis.applyProjectSessionFilter = applyProjectSessionFilter;`, sandbox);
  return { filter: sandbox.applyProjectSessionFilter, searches, projectRows, recentEntries, sandbox };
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

test('プロジェクト行のセッション一覧には未アーカイブだけを置き、明示参照後に別dialogへ表示する', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Project', harness.list);
  harness.pending[0].resolve([
    { ...session('active-1', '通常セッション')[0], archived: false },
    { ...session('archived-1', '保管セッション')[0], archived: true },
  ]);
  await refresh;

  assert.deepEqual(harness.list.children.map((row) => row.children[0].dataset.sessionId), ['active-1'],
    'プロジェクト行の一覧には通常セッションだけを描画する');
  assert.deepEqual(harness.archivedList.children, [], '通常の一覧更新ではアーカイブ行を生成しない');

  const showArchived = harness.refresh('Project', harness.list, { includeArchived: true });
  harness.pending[1].resolve([
    { ...session('active-1', '通常セッション')[0], archived: false },
    { ...session('archived-1', '保管セッション')[0], archived: true },
  ]);
  await showArchived;
  assert.deepEqual(harness.archivedList.children.map((row) => row.children[0].dataset.sessionId), ['archived-1'],
    'アーカイブ済みセッションは別の参照先だけに描画する');
});

test('一覧更新は親子順と深さを行に反映し、アーカイブした親を通常一覧へ混ぜない', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Project', harness.list, { includeArchived: true });
  harness.pending[0].resolve([
    ...session('child', '子').map((item) => ({ ...item, parent_session_id: 'root' })),
    ...session('root', '親'), ...session('archived', '保管').map((item) => ({ ...item, archived: true })),
    ...session('orphan', '独立').map((item) => ({ ...item, parent_session_id: 'archived' })),
  ]);
  await refresh;
  assert.deepEqual(harness.list.children.map((row) => [row.children[0].dataset.sessionId, row.dataset.sessionBranchDepth]),
    [['root', '0'], ['child', '1'], ['orphan', '0']]);
  assert.equal(harness.list.children[1].style.getPropertyValue('--session-branch-depth'), '1');
  assert.deepEqual(harness.archivedList.children.map((row) => row.children[0].dataset.sessionId), ['archived']);
});

test('Project行は遅いプロフィール・Quick Request・Session取得を待たずに一覧へ表示する', async () => {
  const source = await readFile(rendererPath, 'utf8');
  const renderProjects = source.match(/async function renderProjects\(names, refreshRevision\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  const clear = renderProjects.indexOf('projectList.replaceChildren()');
  const loop = renderProjects.indexOf('for (const name of names)');
  const mount = renderProjects.indexOf('projectList.append(item)');
  const sessionsLoad = renderProjects.indexOf('void refreshSessions(name, sessionList)');
  assert.ok(clear >= 0 && clear < loop, '更新開始時に古い一覧を外してからProject行を作る');
  assert.ok(mount > loop && mount < sessionsLoad,
    'Session一覧取得を待たずProject名と行を一覧へ追加する');
  assert.match(renderProjects, /void Promise\.all\(\[window\.ataraxia\.agentProfiles\.list\(\)/u,
    'プロフィール設定の取得をProject行の表示前にawaitしない');
  assert.match(renderProjects, /void quickRequestManager\.loaded/u,
    'Quick Requestの読込完了をProject行の表示条件にしない');
});

test('検索欄が空なら全Projectと全Project内Session、最近の10件だけを表示する', async () => {
  const harness = await createFilterHarness();
  await harness.filter('', 1);
  assert.deepEqual(harness.searches, [], '空の検索を検索APIへ送らない');
  for (const { row, entries } of harness.projectRows) {
    assert.equal(row.hidden, false, 'SessionがないProjectも含めてすべて表示する');
    for (const { row: sessionRow } of entries) assert.equal(sessionRow.hidden, false);
  }
  for (const [index, { row }] of harness.recentEntries.entries()) {
    assert.equal(row.hidden, index >= 10, '最近のSessionは先頭10件だけ表示する');
  }
});

test('検索中は一致したProject・Sessionだけを表示し、検索結果の意味を維持する', async () => {
  const harness = await createFilterHarness({ query: 'needle', matches: [
    { projectName: 'Alpha', session: { id: 'a1' } },
    { projectName: 'Alpha', session: { id: 'recent-1' } },
  ] });
  await harness.filter('needle', 1);
  assert.deepEqual(harness.searches, ['needle']);
  assert.equal(harness.projectRows[0].row.hidden, false);
  assert.equal(harness.projectRows[0].entries[0].row.hidden, false);
  assert.equal(harness.projectRows[0].entries[1].row.hidden, true);
  assert.equal(harness.projectRows[1].row.hidden, true);
  assert.equal(harness.recentEntries[0].row.hidden, true);
  assert.equal(harness.recentEntries[1].row.hidden, false);
});

test('アーカイブ済みSessionだけが検索一致した場合もProjectの参照操作を残す', async () => {
  const harness = await createFilterHarness({ query: 'archived:true', matches: [
    { projectName: 'Alpha', session: { id: 'archived-a1', archived: true } },
  ] });
  await harness.filter('archived:true', 1);
  assert.equal(harness.projectRows[0].row.hidden, false,
    'Sessionボタンがまだ描画されていなくても、該当Projectのアーカイブ参照経路を表示する');
  assert.equal(harness.projectRows[0].entries.every(({ row }) => row.hidden), true,
    'アーカイブ済みの検索一致で通常Session行を誤表示しない');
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

test('頻繁なSession選択は常時表示し、状態と優先度は閉じたPopoverにまとめる', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Project', harness.list);
  harness.pending[0].resolve(session('session-1', '対象Session'));
  await refresh;

  const row = harness.list.children[0];
  assert.equal(row.children.length, 4, '一覧行にはSession選択、新規作成、操作アイコン、Popoverを持つ');
  const [selectButton, createButton, actionsTrigger, actions] = row.children;
  assert.equal(createButton.dataset.icon, 'new-session');
  assert.equal(selectButton.dataset.sessionSelect, 'session-1');
  assert.equal(actionsTrigger.dataset.sessionActionsTrigger, 'session-1');
  assert.equal(actionsTrigger.getAttribute('popovertarget'), actions.id);
  assert.equal(actions.getAttribute('popover'), 'auto');
  const controls = actions.children[0];
  const identityGroup = controls.children.find((child) => child.dataset.sessionMenuGroup === 'identity');
  const classificationLabels = identityGroup.children.filter((child) =>
    child.className === 'session-classification-control');
  assert.equal(classificationLabels.length, 2, '状態と優先度の両方を操作内で利用できる');
  assert.equal(classificationLabels[0].children.find((child) => child.dataset.sessionStatus)?.dataset.sessionStatus, 'session-1');
  assert.equal(classificationLabels[1].children.find((child) => child.dataset.sessionPriority)?.dataset.sessionPriority, 'session-1');
});

test('Session行の右クリックは親Projectへ伝播せず、同じ操作Popoverを画面内に開く', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Project', harness.list);
  harness.pending[0].resolve(session('session-context', '操作対象'));
  await refresh;

  const row = harness.list.children[0];
  const [, , trigger, actions] = row.children;
  let prevented = false;
  let stopped = false;
  row.listeners.get('contextmenu')({
    clientX: 790,
    clientY: 590,
    preventDefault() { prevented = true; },
    stopPropagation() { stopped = true; },
  });

  assert.equal(prevented, true, 'ブラウザーとProjectの右クリックメニューを抑止する');
  assert.equal(stopped, true, '右クリックが親Project操作へ伝播しない');
  assert.equal(actions.showPopoverCalls, 1, '右クリックからSessionの共有Popoverを開く');
  assert.equal(actions.style.getPropertyValue('position-area'), 'none');
  assert.equal(actions.style.getPropertyValue('left'), '542px', '右端で画面内へ戻す');
  assert.equal(actions.style.getPropertyValue('top'), '412px', '下端で画面内へ戻す');
  assert.equal(actions.style.getPropertyValue('visibility'), '');
  assert.equal(trigger.focusCalls, 1, '開いたメニューの操作トリガーへフォーカスする');
});
