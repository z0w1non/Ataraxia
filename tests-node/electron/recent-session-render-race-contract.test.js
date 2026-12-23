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

function element() {
  return {
    children: [], dataset: {}, attributes: {}, listeners: {}, classList: { add() {} }, hidden: false, textContent: '',
    style: { setProperty() {}, removeProperty() {} },
    append(...children) { this.children.push(...children); },
    replaceChildren(...children) { this.children = [...children]; },
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(name, listener) { this.listeners[name] = listener; },
  };
}

async function createRendererHarness(selectedSession = null) {
  const source = await readFile(rendererPath, 'utf8');
  assert.match(source, /let recentSessionRefreshRevision\s*=\s*0/u,
    '最近Session一覧の要求世代をRenderer内で追跡すること');
  const refreshFunction = source.match(/async function refreshRecentSessions\(\) \{[\s\S]*?\n\}/u)?.[0];
  const createRowFunction = source.match(/function createSessionRow\(projectName, session, list[\s\S]*?\n\}/u)?.[0];
  assert.ok(refreshFunction, '実Rendererの最近Session更新関数を読み取れること');
  assert.ok(createRowFunction, '共有Session行生成関数を読み取れること');
  const pending = [];
  const recentSessionList = element();
  const recentSessionDetails = element();
  const recentSessionStatus = element();
  const selected = [];
  const sandbox = {
    createSessionMenuBindings: () => ({}),
    window: { ataraxia: { sessions: { recent: () => {
      const request = deferred(); pending.push(request); return request.promise;
    } } } },
    document: { createElement: () => element() },
    createUiControlElement: (documentRef, tagName) => { const control = documentRef.createElement(tagName); control.classList.add(`ui-${tagName}`); return control; },
    recentSessionList, recentSessionDetails, recentSessionStatus,
    selectedSession,
    localeData: { targetLocale: {} },
    resolveUiTranslationKeys: (_, keys) => keys,
    getProjectRows: () => [],
    setSessionWorkflowIndicator() {},
    isSessionWorkflowActive: () => false,
    recentSessionRefreshRevision: 0,
    translate: (value) => value,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
    selectSession(projectName, session) { selected.push({ projectName, session }); },
    getProjectRows: () => [],
    reactRuntime: { createReactSessionRow: (props) => props },
    renderReactElements(target, rows) {
      target.replaceChildren(...rows.map((props) => {
        assert.equal(props.recent, true);
        const row = element();
        const button = element();
        button.dataset = { projectName: props.projectName, recentSessionSelect: props.session.id };
        button.setAttribute('aria-pressed', String(props.selected));
        if (props.session.pinned) button.append({ className: 'session-pin-indicator' });
        button.append({ dataset: { sessionLabel: '' }, textContent: props.session.title },
          { dataset: { sessionState: props.session.id }, textContent: [props.session.unread ? props.labels.unread : '', props.projectName].filter(Boolean).join(' · ') },
          { dataset: { sessionTags: props.session.id }, textContent: props.labels.tags, hidden: true });
        button.setAttribute('aria-label', props.labels.accessible);
        button.addEventListener('click', props.onSelect);
        row.append(button);
        return row;
      }));
    },
    renderReactList(target, rows) {
      const children = rows.map(({ populate }) => {
        const row = element();
        populate(row);
        return row;
      });
      target.replaceChildren(...children);
    },
    applyProjectSessionFilter() {},
  };
  vm.runInNewContext(`let sessionRowRenderRevision = 0;\n${createRowFunction}\n${refreshFunction}\nglobalThis.refreshRecentSessions = refreshRecentSessions;`, sandbox);
  return { refresh: sandbox.refreshRecentSessions, pending, recentSessionList, recentSessionDetails, recentSessionStatus, selected };
}

function recentSession(id, title) {
  return [{ projectName: 'Project', session: { id, title, pinned: false, unread: false } }];
}

test('遅れて完了した古い最近Session一覧要求は最新のDOMを上書きしない', async () => {
  const harness = await createRendererHarness();
  const older = harness.refresh();
  const newer = harness.refresh();
  harness.pending[1].resolve(recentSession('new', '新しいSession'));
  await newer;
  harness.pending[0].resolve(recentSession('old', '古いSession'));
  await older;
  assert.equal(harness.recentSessionList.children[0].children[0].dataset.recentSessionSelect, 'new');
  assert.equal(harness.recentSessionList.children[0].children[0].children[0].textContent, '新しいSession');
});

test('古い最近Session一覧要求の失敗は最新一覧を消さず、失敗statusも上書きしない', async () => {
  const harness = await createRendererHarness();
  const older = harness.refresh();
  const newer = harness.refresh();
  harness.pending[1].resolve(recentSession('new', '新しいSession'));
  await newer;
  harness.pending[0].reject(new Error('synthetic old request failure'));
  await older;
  assert.equal(harness.recentSessionList.children[0].children[0].dataset.recentSessionSelect, 'new');
  assert.equal(harness.recentSessionDetails.hidden, false);
  assert.equal(harness.recentSessionStatus.textContent, '');
});

test('最近Session一覧は分類順・状態名・5件の未固定既読上限を保ち正しいSessionを開く', async () => {
  const harness = await createRendererHarness({ projectName: 'Gamma', id: 'read-1' });
  const entries = [
    { projectName: 'Alpha', session: { id: 'pinned-unread', title: '固定未読', pinned: true, unread: true } },
    { projectName: 'Alpha', session: { id: 'pinned-read', title: '固定既読', pinned: true, unread: false } },
    { projectName: 'Beta', session: { id: 'unread', title: '未固定未読', pinned: false, unread: true } },
    ...Array.from({ length: 5 }, (_, index) => ({ projectName: 'Gamma', session: {
      id: `read-${index}`, title: `未固定既読${index}`, pinned: false, unread: false,
    } })),
  ];
  const refresh = harness.refresh();
  harness.pending[0].resolve(entries);
  await refresh;

  const buttons = harness.recentSessionList.children.map((item) => item.children[0]);
  assert.deepEqual(buttons.map((button) => [button.dataset.projectName, button.dataset.recentSessionSelect]),
    entries.map((entry) => [entry.projectName, entry.session.id]));
  assert.deepEqual(buttons.map((button) => button.attributes['aria-pressed']),
    ['false', 'false', 'false', 'false', 'true', 'false', 'false', 'false'],
    'Project名とSession IDが両方一致する最近項目だけが選択中として公開されること');
  assert.deepEqual(buttons.map((button) => button.children.find((child) => child.dataset?.sessionState)?.textContent), [
    '未読 · Alpha', 'Alpha', '未読 · Beta',
    ...Array.from({ length: 5 }, () => 'Gamma'),
  ]);
  assert.equal(buttons[0].children[0].className, 'session-pin-indicator');
  assert.equal(buttons[1].children[0].className, 'session-pin-indicator');
  assert.ok(buttons.every((button) => button.children.find((child) => child.dataset?.sessionTags)?.hidden), '最近一覧の重複する補助ラベルを表示しない');
  assert.ok(buttons[0].attributes['aria-label'].includes('固定済み')
    && buttons[0].attributes['aria-label'].includes('未読'));
  assert.ok(buttons[1].attributes['aria-label'].includes('固定済み')
    && !buttons[1].attributes['aria-label'].includes('未読'));
  buttons[4].listeners.click();
  assert.deepEqual(harness.selected, [{ projectName: 'Gamma', session: entries[4].session }]);
});
