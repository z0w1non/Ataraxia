import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { getSessionBranchTree } from '../../src/domain/session-branch-navigation.js';
import { DIALOG_FOCUS_RELEASE_DELAY_MS } from '../../src/electron/dialog-focus-return.js';
import { createMenuOperation } from '../../src/electron/ui-menu-operation.js';

const rendererPath = new URL('../../src/electron/project-ui.js', import.meta.url);

test('Session分類の保存拒否と障害では選択を戻し操作を再開できる', async () => {
  const source = await readFile(rendererPath, 'utf8');
  const saveFunction = source.match(/async function saveSessionClassification\([\s\S]*?\n\}/u)?.[0];
  assert.ok(saveFunction);
  const projectStatus = { textContent: '' };
  const feedback = { message: '' };
  const saveClassification = vm.runInNewContext(`(${saveFunction})`, {
    projectStatus, translate: (value) => value, reportProjectOperationFailure: (message) => { feedback.message = message; },
  });
  for (const [code, expected] of [
    ['SESSION_ACTIVITY_ACTIVE', 'このセッションは実行中のため変更できません。'],
    ['STORAGE_FAILED', 'セッション状態を保存できませんでした。'],
  ]) {
    const select = { value: 'done', disabled: false };
    await saveClassification({ select, previous: 'todo', success: 'saved', async save(value) {
      assert.equal(value, 'done');
      assert.equal(select.disabled, true);
      throw Object.assign(new Error('synthetic failure'), { code });
    } });
    assert.equal(select.value, 'todo');
    assert.equal(select.disabled, false);
    assert.equal(feedback.message, expected);
  }
});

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
    tagName: tagName.toUpperCase(), open: false, isConnected: true, classList: { add() {} },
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

async function createRendererHarness({ misroute = false } = {}) {
  const source = await readFile(rendererPath, 'utf8');
  const refreshFunction = source.match(/async function refreshSessions\(projectName, list[\s\S]*?\) \{[\s\S]*?\n\}/u)?.[0];
  const createRowFunction = source.match(/function createSessionRow\(projectName, session, list[\s\S]*?\n\}/u)?.[0];
  const menuFunction = source.match(/function createSessionMenuBindings\([\s\S]*?\n\}/u)?.[0];
  assert.ok(refreshFunction, '実RendererのProject Session一覧更新関数を読み取れること');
  assert.ok(createRowFunction, '実RendererのSession行生成関数を読み取れること');
  const pending = [];
  const selected = [];
  const saves = [];
  const classificationRequests = [];
  const list = element();
  const sandbox = {
    createMenuOperation,
    innerWidth: 800,
    innerHeight: 600,
    window: { innerWidth: 800, innerHeight: 600, ataraxia: { sessions: {
      setStatus: async (...args) => { saves.push(['status', ...args]); },
      setPriority: async (...args) => { saves.push(['priority', ...args]); },
      list: () => {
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
    selectSession(projectName, session) { selected.push({ projectName, sessionId: session.id }); },
    saveSessionClassification(request) { classificationRequests.push(request); },
    applyProjectSessionFilter() {},
    setSessionWorkflowIndicator() {},
    isSessionWorkflowActive() { return false; },
    getSessionBranchTree,
    renderReactList(target, rows) {
      const children = rows.map(({ populate }) => { const row = element('li'); populate(row); return row; });
      target.replaceChildren(...children);
    },
    reactRuntime: { createReactSessionRow: (props) => props },
    renderReactElements(target, rows) {
      target.replaceChildren(...rows.map((props) => {
        const row = element('li');
        row.classList.add('session-row', 'project-panel-list-row');
        row.dataset.sessionBranchDepth = String(props.session.branch_depth);
        const button = element('button');
        button.dataset.sessionId = props.session.id;
        button.dataset[props.recent ? 'recentSessionSelect' : 'sessionSelect'] = props.session.id;
        button.dataset.projectName = props.projectName;
        button.setAttribute('aria-pressed', String(props.selected));
        button.setAttribute('aria-label', props.labels.accessible);
        button.addEventListener('click', props.onSelect);
        if (props.session.pinned) button.append({ className: 'session-pin-indicator' });
        button.append({ dataset: { sessionLabel: '' }, textContent: props.session.title },
          { dataset: { sessionState: props.session.id }, textContent: [props.session.unread ? props.labels.unread : '', props.recent ? props.projectName : ''].filter(Boolean).join(' · ') },
          { dataset: { sessionTags: props.session.id }, textContent: props.labels.tags, hidden: props.recent });
        row.append(button);
        row.menu = props.menu;
        row.renderKey = props.key;
        const trigger = element('button');
        trigger.dataset.sessionActionsTrigger = props.session.id;
        const popup = element();
        const controls = element();
        for (const [name, items] of Object.entries(props.menu.groups)) {
          const group = element();
          group.dataset.sessionMenuGroup = name;
          for (const item of items) {
            const control = element(item.type === 'classification' ? 'label' : 'button');
            if (item.type === 'classification') {
              control.className = 'session-classification-control';
              const select = element('select');
              select.dataset[item.id === 'status' ? 'sessionStatus' : 'sessionPriority'] = item.sessionId;
              select.listeners.set('change', () => item.change(select));
              control.append(select);
            } else if (item.type === 'submenu') control.dataset.sessionSubmenuTrigger = item.id;
            group.append(control);
          }
          controls.append(group);
        }
        popup.append(controls);
        row.append(trigger, popup);
        return row;
      }));
    },
    sessionListRefreshRevisions: new WeakMap(),
  };
  const rowSource = misroute === 'session'
    ? createRowFunction.replace('selectSession(projectName, session)', "selectSession(projectName, { ...session, id: 'wrong' })")
    : misroute ? createRowFunction.replace('selectSession(projectName, session)', "selectSession('Wrong', session)") : createRowFunction;
  vm.runInNewContext(`let sessionRowRenderRevision = 0;\n${rowSource}\n${menuFunction}\n${refreshFunction}\nglobalThis.refreshSessions = refreshSessions;`, sandbox);
  return { refresh: sandbox.refreshSessions, pending, selected, saves, classificationRequests, list, sandbox, archivedList: list.projectRow.archivedList };
}

test('一覧を外した後の取得完了は検索更新や行描画を起こさない', async () => {
  const harness = await createRendererHarness();
  let filters = 0;
  harness.sandbox.applyProjectSessionFilter = () => { filters += 1; };
  harness.list.isConnected = true;
  const refresh = harness.refresh('Alpha', harness.list);
  harness.list.isConnected = false;
  harness.pending[0].resolve(session('old', '古いSession'));
  await refresh;
  assert.equal(filters, 0);
  assert.equal(harness.list.children.length, 0);
});

test('一覧を外した後の取得失敗は現在の画面へ伝播しない', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Alpha', harness.list);
  harness.list.isConnected = false;
  harness.pending[0].reject(new Error('synthetic failure'));
  await refresh;
});

test('取得中に選択が変わっても同じIDの別プロジェクトを選択表示しない', async () => {
  const harness = await createRendererHarness();
  harness.sandbox.selectedSession = { projectName: 'Alpha', id: 'same' };
  const refresh = harness.refresh('Alpha', harness.list);
  harness.sandbox.selectedSession = { projectName: 'Beta', id: 'same' };
  harness.pending[0].resolve(session('same', '合成Session'));
  await refresh;
  assert.equal(harness.list.children[0].children[0].getAttribute('aria-pressed'), 'false');
  assert.deepEqual(harness.selected, []);
});

test('各セッションの状態と優先度は所有プロジェクトとIDへ保存される', async () => {
  for (const project of ['Alpha', 'Beta']) {
    const harness = await createRendererHarness();
    const refresh = harness.refresh(project, harness.list);
    harness.pending[0].resolve(session('same-id', '合成セッション'));
    await refresh;
    function visit(node) {
      if (node.dataset?.sessionStatus || node.dataset?.sessionPriority) node.listeners.get('change')();
      for (const child of node.children ?? []) visit(child);
    }
    visit(harness.list.children[0]);
    assert.equal(harness.classificationRequests.length, 2);
    for (const request of harness.classificationRequests) await request.save('high');
    assert.deepEqual(harness.saves, [['status', project, 'same-id', 'high'], ['priority', project, 'same-id', 'high']]);
  }
});

test('長い名前と保管済みセッションは一覧と保管一覧で正しい対象を保持する', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Alpha', harness.list, { includeArchived: true });
  const longTitle = '名'.repeat(64);
  harness.pending[0].resolve([
    ...session('active', longTitle),
    { ...session('archived', '保管済み')[0], archived: true },
  ]);
  await refresh;
  const button = harness.list.children[0].children[0];
  assert.equal(button.children[0].textContent, longTitle);
  assert.ok(button.getAttribute('aria-label').includes(longTitle));
  assert.equal(harness.archivedList.children[0].children[0].dataset.sessionId, 'archived');
  button.listeners.get('click')();
  assert.deepEqual(harness.selected, [{ projectName: 'Alpha', sessionId: 'active' }]);
});

test('Session共通メニューの構造は代表で照合し、個別状態と選択先は各行に保持する', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Alpha', harness.list);
  harness.pending[0].resolve([
    ...session('first', '先頭'),
    { ...session('second', '後続')[0], pinned: true, unread: true, status: 'done', priority: 'high' },
  ]);
  await refresh;
  const rows = harness.list.children;
  assert.equal(rows.length, 2);
  const signature = (node) => ({ tag: node.tagName, className: node.className ?? '',
    keys: Object.keys(node.dataset ?? {}).sort(), group: node.dataset?.sessionMenuGroup ?? null,
    submenu: node.dataset?.sessionSubmenuTrigger ?? null,
    children: (node.children ?? []).map(signature) });
  assert.deepEqual(signature(rows[0].children[2]), signature(rows[1].children[2]));
  for (const row of rows) row.children[0].listeners.get('click')();
  assert.deepEqual(harness.selected, [{ projectName: 'Alpha', sessionId: 'first' },
    { projectName: 'Alpha', sessionId: 'second' }]);
  assert.equal(rows[0].children[0].getAttribute('aria-label').includes('未読'), false);
  assert.equal(rows[1].children[0].getAttribute('aria-label').includes('未読'), true);
});

test('合成セッション誤配送は選択先のプロジェクトとIDの照合で検出する', async () => {
  for (const misroute of [false, true]) {
    const harness = await createRendererHarness({ misroute });
    const refresh = harness.refresh('Alpha', harness.list);
    harness.pending[0].resolve(session('session-alpha', '合成セッション'));
    await refresh;
    harness.list.children[0].children[0].listeners.get('click')();
    assert.equal(harness.selected.length, 1);
    const delivered = harness.selected[0];
    const matches = delivered.projectName === 'Alpha' && delivered.sessionId === 'session-alpha';
    assert.equal(matches, !misroute);
  }
});

test('同じ誤配送変異で代表検査が見逃すID変更を全件側の照合が検出する', async () => {
  for (const mutation of [false, true, 'session']) {
    const harness = await createRendererHarness({ misroute: mutation });
    const refresh = harness.refresh('Alpha', harness.list);
    harness.pending[0].resolve(session('session-alpha', '合成セッション'));
    await refresh;
    harness.list.children[0].children[0].listeners.get('click')();
    const delivered = harness.selected[0];
    const representativeDetected = delivered.projectName !== 'Alpha';
    const fullDetected = representativeDetected || delivered.sessionId !== 'session-alpha';
    assert.equal(representativeDetected, mutation === true);
    assert.equal(fullDetected, Boolean(mutation));
  }
});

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
  assert.equal(harness.list.children[1].dataset.sessionBranchDepth, '1');
  assert.deepEqual(harness.archivedList.children.map((row) => row.children[0].dataset.sessionId), ['archived']);
});

test('Project行は遅いプロフィール・Quick Request・Session取得を待たずに一覧へ表示する', async () => {
  const source = await readFile(rendererPath, 'utf8');
  const renderProjects = source.match(/async function renderProjects\(names, refreshRevision\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  const row = source.match(/function populateProjectRow\(name, item, refreshRevision, initiallyExpanded = true\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(renderProjects, /disposeReactLists\([\s\S]*?renderReactElements\(projectList, names\.map/u,
    '古い一覧を破棄してからProject行を描画する');
  assert.match(renderProjects, /map\(item => populateProjectRow\(item\.dataset\.listKey, item, refreshRevision/u);
  assert.match(row, /const sessionsReady = refreshSessions\(name, sessionList\)/u,
    'Session一覧取得を待たずProject名と行を一覧へ追加する');
  assert.doesNotMatch(renderProjects, /await Promise\.all\(sessionsReady\)/u);
  assert.match(row, /void Promise\.all\(\[window\.ataraxia\.agentProfiles\.list\(\)/u,
    'プロフィール設定の取得をProject行の表示前にawaitしない');
  assert.match(row, /void quickRequestManager\.loaded/u,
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

test('頻繁なSession選択と分類操作は各セッションの対象を保持する', async () => {
  const harness = await createRendererHarness();
  const refresh = harness.refresh('Project', harness.list);
  harness.pending[0].resolve(session('session-1', '対象Session'));
  await refresh;
  const row = harness.list.children[0];
  assert.equal(row.children[0].dataset.sessionSelect, 'session-1');
  const { groups } = row.menu;
  assert.deepEqual(Object.keys(groups), ['identity', 'conversation', 'checkpoints', 'prompts', 'configuration', 'danger']);
  assert.deepEqual(Array.from(groups.identity).filter((item) => item.type === 'classification').map((item) => [item.id, item.sessionId]),
    [['status', 'session-1'], ['priority', 'session-1']]);
  assert.deepEqual(Array.from(groups.configuration).filter((item) => item.type === 'submenu').map((item) => item.id),
    ['agent-profile', 'model-parameter-preset']);
});

test('同じセッションの再取得は行の識別子を維持し別プロジェクトと区別する', async () => {
  const harness = await createRendererHarness();
  const first = harness.refresh('Alpha', harness.list);
  harness.pending[0].resolve(session('same', '最初'));
  await first;
  const key = harness.list.children[0].renderKey;
  const second = harness.refresh('Alpha', harness.list);
  harness.pending[1].resolve(session('same', '更新'));
  await second;
  assert.equal(harness.list.children[0].renderKey, key);
  const other = harness.refresh('Beta', harness.list);
  harness.pending[2].resolve(session('same', '別'));
  await other;
  assert.notEqual(harness.list.children[0].renderKey, key);
});

test('Session行の右クリックは親Projectへ伝播せず、共有Popoverを開く', async () => {
  const [row, menu] = await Promise.all(['react-session-row.js', 'react-session-menu.js'].map((file) =>
    readFile(new URL('../../src/electron/' + file, import.meta.url), 'utf8')));
  assert.match(row, /onContextMenu: [\s\S]*?event\.preventDefault\(\); event\.stopPropagation\(\); controller\.current\?\.openAt\(event\.clientX, event\.clientY\)/u);
  assert.match(menu, /openAt\(x, y\)[\s\S]*?positionPopup\(target, anchor\.current\);[\s\S]*?target\.showPopover\(\)/u);
  assert.match(menu, /popoverTarget: popupId/u);
});

{
const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const invalidate = source.match(/function invalidateRelatedConversationSearch\(\) \{[\s\S]*?\n\}/u)?.[0];
const close = source.match(/function closeRelatedConversationSearch\(\) \{[\s\S]*?\n\}/u)?.[0];
const submit = source.match(/relatedConversationSearchForm\.addEventListener\('submit',\s*(async \(event\) => \{[\s\S]*?\n\})\);/u)?.[1];
assert.ok(invalidate && close && submit, '実Rendererの取消と検索イベントを読み取れること');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

test('取消済み検索の遅延応答は再開した検索の表示と操作状態を変更しない', async () => {
  for (const outcome of ['resolve', 'reject']) {
    const requests = [];
    const cancellations = [];
    const status = { textContent: '' };
    const results = { clears: 0, replaceChildren() { this.clears++; } };
    const dialog = { open: true, close() { this.open = false; } };
    const button = { disabled: false };
    let nextId = 0;
    const sandbox = {
      relatedConversationSearchRevision: 0, relatedConversationSearchOperationId: undefined,
      relatedConversationSearchTarget: { projectName: 'Alpha', sessionId: 'a' },
      relatedConversationSearchDialog: dialog, relatedConversationSearchSubmit: button,
      relatedConversationSearchStatus: status, relatedConversationSearchResults: results,
      renderReactElements: (list, rows) => { assert.equal(list, results); assert.equal(rows.length, 0); list.replaceChildren(); },
      relatedConversationSearchQuery: { value: 'query' }, relatedConversationSearchForm: { reportValidity: () => true },
      crypto: { randomUUID: () => `operation-${++nextId}` }, translate: (value) => value,
      window: { ataraxia: { conversation: {
        searchRelated(...args) { const pending = deferred(); requests.push({ args, ...pending }); return pending.promise; },
        async cancelRelatedSearch(id) { cancellations.push(id); },
      } } },
    };
    vm.runInNewContext(`${invalidate}\n${close}\nglobalThis.closeSearch = closeRelatedConversationSearch;\nglobalThis.submitSearch = ${submit};`, sandbox);
    const event = { preventDefault() {} };
    const old = sandbox.submitSearch(event);
    sandbox.closeSearch();
    assert.deepEqual(cancellations, ['operation-1']);
    dialog.open = true;
    sandbox.relatedConversationSearchTarget = { projectName: 'Beta', sessionId: 'b' };
    const current = sandbox.submitSearch(event);
    const currentStatus = status.textContent;
    const clears = results.clears;
    if (outcome === 'resolve') requests[0].resolve({ status: 'ok', results: [] });
    else requests[0].reject(new Error('synthetic failure'));
    await old;
    assert.equal(status.textContent, currentStatus);
    assert.equal(results.clears, clears);
    assert.equal(button.disabled, true);
    assert.equal(sandbox.relatedConversationSearchOperationId, 'operation-2');
    assert.equal(JSON.stringify(requests[1].args), JSON.stringify(['operation-2', 'Beta', 'b', 'query']));
    requests[1].resolve({ status: 'ok', results: [] });
    await current;
    assert.equal(button.disabled, false);
    assert.equal(sandbox.relatedConversationSearchOperationId, undefined);
  }
});

test('閉じた要約生成の遅延応答は別Sessionの編集内容と操作状態を変更しない', async () => {
  const generate = source.match(/sessionSummaryGenerate\.addEventListener\('click',\s*(async \(\) => \{[\s\S]*?\n\})\);/u)?.[1];
  const close = source.match(/function closeSessionSummary\(returnValue\) \{[\s\S]*?\n\}/u)?.[0];
  const onClose = source.match(/sessionSummaryDialog\.addEventListener\('close',\s*(\(\) => \{[\s\S]*?\n\})\);/u)?.[1];
  assert.ok(generate && close && onClose);
  for (const outcome of ['resolve', 'reject']) {
    const pending = deferred();
    const cancellations = [];
    const calls = [];
    const dialog = { open: true, close() { this.open = false; sandbox.onClose(); } };
    const sandbox = {
      DIALOG_FOCUS_RELEASE_DELAY_MS, sessionSummaryTarget: { projectName: 'Alpha', sessionId: 'a' }, sessionSummaryRevision: 0,
      sessionSummaryOperationId: undefined, closingSessionSummaryTarget: undefined,
      closingSessionSummaryOperationId: undefined, sessionSummaryReturnFocus: undefined,
      sessionSummaryDialog: dialog, sessionSummaryGenerate: { disabled: false }, sessionSummarySave: { disabled: false },
      sessionSummaryEditor: { value: 'Alpha draft' }, sessionSummaryStatus: { textContent: '' },
      crypto: { randomUUID: () => 'operation-a' }, translate: (value) => value, setTimeout() {},
      window: { ataraxia: { sessions: {
        generateSummary(...args) { calls.push(args); return pending.promise; },
        async cancelSummary(id) { cancellations.push(id); },
      } } },
    };
    vm.runInNewContext(`${close}\nglobalThis.onClose = ${onClose};\nglobalThis.generate = ${generate};\nglobalThis.closeSummary = closeSessionSummary;`, sandbox);
    const old = sandbox.generate();
    sandbox.closeSummary('cancelled');
    assert.deepEqual(cancellations, ['operation-a']);
    assert.equal(JSON.stringify(calls), JSON.stringify([['operation-a', 'Alpha', 'a']]));
    dialog.open = true;
    sandbox.sessionSummaryTarget = { projectName: 'Beta', sessionId: 'b' };
    sandbox.sessionSummaryEditor.value = 'Beta draft';
    sandbox.sessionSummaryStatus.textContent = 'Beta status';
    sandbox.sessionSummaryGenerate.disabled = true;
    sandbox.sessionSummarySave.disabled = true;
    sandbox.sessionSummaryOperationId = 'operation-b';
    if (outcome === 'resolve') pending.resolve({ summary: 'Alpha result' });
    else pending.reject(new Error('synthetic failure'));
    await old;
    assert.equal(sandbox.sessionSummaryEditor.value, 'Beta draft');
    assert.equal(sandbox.sessionSummaryStatus.textContent, 'Beta status');
    assert.equal(sandbox.sessionSummaryGenerate.disabled, true);
    assert.equal(sandbox.sessionSummarySave.disabled, true);
    assert.equal(sandbox.sessionSummaryOperationId, 'operation-b');
  }
});

}
