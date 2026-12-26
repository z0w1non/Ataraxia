import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { executeWindowShortcut } from '../../src/application/window-shortcut-application.js';
import { formatUiTranslation, localeData } from './renderer-test-localization.js';

const rendererUrl = new URL('../../src/electron/project-ui.js', import.meta.url);

async function createHarness({ selectionFailure = false, creationFailure = false } = {}) {
  const source = await readFile(rendererUrl, 'utf8');
  const handler = source.match(/async function createProjectSession\(projectName, trigger\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(handler, '実RendererのProject Session作成関数を抽出できること');
  const created = { id: 'created-session', title: 'New session' };
  const trigger = { disabled: false };
  const sessionList = {};
  const row = { dataset: { projectName: 'Project' }, querySelector: () => sessionList };
  const sandbox = {
    getProjectRows: () => [row],
    window: { ataraxia: { sessions: { create: async () => {
      if (creationFailure) throw new Error('synthetic session create failure');
      return created;
    } } } },
    refreshSessions: async () => { throw new Error('synthetic sidebar refresh failure'); },
    selectSession: async () => {
      if (selectionFailure) throw new Error('synthetic session selection failure');
      try {
        await sandbox.refreshSessions();
        return { warnings: [] };
      } catch { return { warnings: ['Could not load the session list.'] }; }
    },
    projectStatus: { textContent: '' }, formatUiTranslation, localeData,
    reportProjectOperationFailure(message) { sandbox.projectFeedback = message; sandbox.projectStatus.textContent = ''; },
    translate: (value) => ({
      'セッションを作成しました。': 'Session created.',
      'セッションを作成できませんでした。プロジェクトと保存先を確認してください。': 'Session creation failed.',
      'セッション一覧を読み込めませんでした。': 'Could not load the session list.',
      'セッションは作成されましたが、選択を完了できませんでした。': 'Session was created, but it could not be selected.',
    })[value] ?? value,
  };
  vm.runInNewContext(`${handler}\nglobalThis.createProjectSession = createProjectSession;`, sandbox);
  return { create: sandbox.createProjectSession, created, trigger, sandbox };
}

test('Session保存成功とsidebar更新失敗を区別し、作成成功と一覧警告を表示する', async () => {
  const harness = await createHarness();
  const result = await harness.create('Project', harness.trigger);

  assert.equal(result, harness.created);
  assert.equal(harness.sandbox.projectStatus.textContent, 'Session created. Could not load the session list.');
  assert.equal(harness.trigger.disabled, false);
});

test('Session作成handlerは作成成功後に独自のSidebar再取得を先行しない', async () => {
  const source = await readFile(rendererUrl, 'utf8');
  const handler = source.match(/async function createProjectSession\(projectName, trigger\) \{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.ok(handler.includes('await selectSession(projectName, created)')
    && handler.includes('...(selection?.warnings ?? [])')
    && !handler.includes('await refreshSessions(projectName, sessionList)'));
});

test('Session作成成功後の選択失敗をSession作成失敗として扱わない', async () => {
  const harness = await createHarness({ selectionFailure: true });
  const result = await harness.create('Project', harness.trigger);

  assert.equal(result, harness.created);
  assert.equal(harness.sandbox.projectFeedback,
    'Session was created, but it could not be selected.');
  assert.equal(harness.trigger.disabled, false);
});

test('Session保存自体の失敗だけを作成失敗として通知する', async () => {
  const harness = await createHarness({ creationFailure: true });
  const result = await harness.create('Project', harness.trigger);

  assert.equal(result, false);
  assert.equal(harness.sandbox.projectFeedback, 'Session creation failed.');
  assert.equal(harness.trigger.disabled, false);
});

test('新規Sessionのショートカット中に選択や下書きが変わっても別の入力を消さない', async () => {
  const source = await readFile(rendererUrl, 'utf8');
  const handler = source.match(/async function runWindowShortcut\(action\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(handler);
  for (const scenario of ['switched', 'edited', 'selection-failed', 'normal', 'new-draft']) {
    const original = { projectName: 'Project', id: 'old' };
    const drafts = new Map([['old', 'confirmed draft']]);
    const input = { value: 'confirmed draft', dispatchEvent() {}, focus() {} };
    const sandbox = {
      executeWindowShortcut, selectedSession: original, conversationRequest: input, Event,
      getProjectRows: () => [{ hidden: false, dataset: { projectName: 'Project' }, querySelector: () => ({}) }],
      setPrimaryView() {}, confirmDraftDiscard: async () => true,
      sessionDraftStore: { get: (_, id) => drafts.get(id) ?? '', set: (_, id, value) => drafts.set(id, value) },
      createProjectSession: async () => {
        if (scenario === 'edited') { drafts.set('old', 'edited draft'); input.value = 'edited draft'; }
        if (scenario === 'switched') { sandbox.selectedSession = { projectName: 'Other', id: 'other' }; input.value = 'other draft'; }
        if (scenario === 'normal') { sandbox.selectedSession = { projectName: 'Project', id: 'new' }; input.value = ''; }
        if (scenario === 'new-draft') { sandbox.selectedSession = { projectName: 'Project', id: 'new' }; input.value = 'new draft'; }
        return { id: 'new' };
      },
      projectStatus: {}, translate: (value) => value,
    };
    vm.runInNewContext(`${handler}\nglobalThis.run = runWindowShortcut;`, sandbox);
    await sandbox.run('new_session');
    if (scenario === 'normal' || scenario === 'new-draft') assert.equal(drafts.get('old'), '', scenario);
    else assert.equal(drafts.get('old'), scenario === 'edited' ? 'edited draft' : 'confirmed draft', scenario);
    if (scenario === 'switched') assert.equal(input.value, 'other draft');
    if (scenario === 'edited') assert.equal(input.value, 'edited draft');
    if (scenario === 'new-draft') assert.equal(input.value, 'new draft');
  }
});
