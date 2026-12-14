import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createConversationApplication } from '../../src/application/conversation-application.js';
import { createConversationWorkflowApplication } from '../../src/application/conversation-workflow-application.js';
import { appendAssistantReport, createRequestConversation, setConversationRequestStatus } from '../../src/domain/conversation-model.js';
import { renderConversationEntries } from '../../src/electron/conversation-entry-renderer.js';
import { createUiControlElement } from '../../src/electron/ui-control-catalog.js';

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.children = [];
    this.dataset = {};
    this.attributes = new Map();
    this.classNames = new Set();
    this.classList = { add: (...names) => names.forEach((name) => this.classNames.add(name)) };
    this.hidden = false;
    this.disabled = false;
    this._textContent = '';
  }
  set className(value) { this.classNames = new Set(String(value).split(/\s+/u).filter(Boolean)); }
  get className() { return [...this.classNames].join(' '); }
  set textContent(value) { this._textContent = String(value); this.children = []; }
  get textContent() { return this._textContent + this.children.map((child) => child.textContent).join(''); }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this._textContent = ''; this.children = [...children]; }
  addEventListener() {}
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  get lastElementChild() { return this.children.at(-1); }
  scrollIntoView() {}
}

function formatUi(strings, ...values) {
  return strings.reduce((result, part, index) => result + part + (values[index] ?? ''), '');
}

function createView(conversation, listElement = new FakeElement('ol')) {
  const documentRef = { createElement: (tagName) => new FakeElement(tagName) };
  renderConversationEntries({
    documentRef,
    listElement,
    conversation,
    createUiControlElement,
    translate: (text) => text,
    formatUi,
    createConversationQuoteSource: (text) => {
      const body = documentRef.createElement('p');
      body.dataset.quotePrimaryBody = 'true';
      body.textContent = text;
      return body;
    },
    appendCodeCopyAction: () => undefined,
    autoScroll: false,
    reduceMotion: true,
  });
  return listElement;
}

function setupConversation(runWorkflow) {
  let sequence = 1;
  const createId = () => `00000000-0000-4000-8000-${String(sequence++).padStart(12, '0')}`;
  const timestamp = '2026-12-13T00:00:00.000Z';
  const savedBySession = new Map();
  const keyFor = (projectName, sessionId) => `${projectName.toLowerCase()}\0${sessionId}`;
  const getSaved = (projectName, sessionId) => structuredClone(savedBySession.get(keyFor(projectName, sessionId))
    ?? { schema_version: 1, artifact_type: 'conversation', entries: [] });
  const save = (projectName, sessionId, conversation) => {
    savedBySession.set(keyFor(projectName, sessionId), conversation);
    return structuredClone(conversation);
  };
  const store = {
    async getConversation(projectName, sessionId) { return getSaved(projectName, sessionId); },
    async addRequest(projectName, sessionId, body) {
      return save(projectName, sessionId, createRequestConversation(getSaved(projectName, sessionId), body, timestamp, { createId }));
    },
    async updateRequestStatus(projectName, sessionId, requestId, status) {
      return save(projectName, sessionId, setConversationRequestStatus(getSaved(projectName, sessionId), requestId, status));
    },
    async addAssistantReport(projectName, sessionId, requestId, responseText, workflowResult) {
      return save(projectName, sessionId, appendAssistantReport(getSaved(projectName, sessionId), requestId, responseText,
        workflowResult, timestamp, createId));
    },
    async setCandidateFavorite(projectName, sessionId) { return getSaved(projectName, sessionId); },
    async setCandidateSnapshot(projectName, sessionId) { return getSaved(projectName, sessionId); },
    async setEntryVisibility(projectName, sessionId) { return getSaved(projectName, sessionId); },
  };
  const conversationApplication = createConversationApplication(store);
  const workflow = createConversationWorkflowApplication({ conversationApplication, executeWorkflow: runWorkflow });
  return { workflow, getSaved };
}

test('バックエンド生成回答とReporterを含む各role結果を会話DOMへ順番どおり描画する', async () => {
  const generatedAnswer = '合成バックエンド回答: 処理が完了しました。';
  const roleHistory = [
    { phase: 'Research', role: 'researcher', status: 'complete', result: { role_text: '根拠を調査しました。' } },
    { phase: 'Planning', role: 'planner', status: 'running', result: { role_text: '未完了の段階です。' } },
    { phase: 'Review', role: 'reviewer', status: 'complete', result: { role_text: '内容を検証しました。' } },
    { phase: 'Report', role: 'reporter', status: 'complete', result: { role_text: '最終結果をまとめました。' } },
  ];
  const { workflow } = setupConversation(async () => ({
    complete: true,
    response_text: generatedAnswer,
    task: { goal: '結果を生成する' },
    state: { phase: 'Complete', history: roleHistory },
  }));

  const result = await workflow({ projectName: 'Synthetic', sessionId: 'session-a', request: '回答を作成してください' });
  assert.equal(result.response_text, generatedAnswer);
  assert.equal(result.conversation.entries[0].response_candidates[0].response_text, generatedAnswer,
    'backend response_textを選択可能な会話候補として保存してください');
  assert.equal(result.conversation.entries[1].body, generatedAnswer, 'backend response_textを回答履歴へ保存してください');
  const view = createView(result.conversation);
  const request = view.children.find((entry) => entry.dataset.entryKind === 'user_query');
  const report = view.children.find((entry) => entry.dataset.entryKind === 'assistant_report');

  assert.ok(request, '送信したユーザー依頼を表示してください');
  assert.ok(report, '完了したバックエンド応答を回答項目として表示してください');
  assert.equal(request.children.find((child) => child.dataset.quotePrimaryBody)?.textContent, '回答を作成してください');
  assert.equal(report.children.find((child) => child.dataset.quotePrimaryBody)?.textContent, generatedAnswer,
    '生成されたresponse_textを回答の表示本文へ反映してください');
  const candidateRow = request.children.find((child) => child.classNames.has('conversation-candidate'));
  assert.ok(candidateRow?.textContent.includes(generatedAnswer), '生成回答を選択可能な候補として依頼項目にも表示してください');
  const roleDetails = report.children.filter((child) => child.tagName === 'DETAILS');
  assert.deepEqual(roleDetails.map((details) => details.children[0].textContent),
    ['Research · researcher', 'Review · reviewer', 'Report · reporter'], '完了したrole結果を実行順に並べてください');
  assert.deepEqual(roleDetails.map((details) => details.children[1].textContent),
    roleHistory.filter((role) => role.status === 'complete').map((role) => role.result.role_text),
    '各roleのrole_textを対応する展開項目に描画してください');
});

test('workflowが未完了なら依頼だけを描画し、回答やReporter結果を先行表示しない', async () => {
  const { workflow } = setupConversation(async () => ({
    complete: false,
    response_text: undefined,
    task: { goal: '継続する' },
    state: { phase: 'Research', history: [] },
  }));
  const result = await workflow({ projectName: 'Synthetic', sessionId: 'session-b', request: '調査してください' });
  const view = createView(result.conversation);
  assert.deepEqual(view.children.map((entry) => entry.dataset.entryKind), ['user_query']);
  assert.equal(view.children[0].children.find((child) => child.dataset.quotePrimaryBody)?.textContent, '調査してください');
});

test('backend失敗時は依頼を失敗状態で残し、生成されていない回答を描画しない', async () => {
  const { workflow, getSaved } = setupConversation(async () => { throw new Error('synthetic backend failure'); });
  await assert.rejects(workflow({ projectName: 'Synthetic', sessionId: 'session-c', request: '失敗を確認してください' }), /synthetic backend failure/u);
  const view = createView(getSaved('Synthetic', 'session-c'));
  assert.deepEqual(view.children.map((entry) => entry.dataset.entryKind), ['user_query']);
  assert.equal(getSaved('Synthetic', 'session-c').entries[0].turn_status, 'failed');
  assert.equal(view.textContent.includes('synthetic backend failure'), false, '内部例外を会話回答として表示しないでください');
});

test('空のbackend応答は回答として保存・表示せず、依頼を失敗状態にする', async () => {
  const { workflow, getSaved } = setupConversation(async () => ({
    complete: true, response_text: '  ', task: {}, state: { phase: 'Complete', history: [] },
  }));
  await assert.rejects(workflow({ projectName: 'Synthetic', sessionId: 'session-empty', request: '回答してください' }), /readable text/u);
  const conversation = getSaved('Synthetic', 'session-empty');
  assert.equal(conversation.entries.length, 1);
  assert.equal(conversation.entries[0].turn_status, 'failed');
  assert.deepEqual(createView(conversation).children.map((entry) => entry.dataset.entryKind), ['user_query']);
});

test('同一セッションの複数回答を履歴順に保持し、別セッションの生成結果と混ぜない', async () => {
  const responses = new Map([['session-a', 'session-a の回答'], ['session-b', 'session-b の回答']]);
  const { workflow } = setupConversation(async ({ sessionId }) => ({
    complete: true,
    response_text: responses.get(sessionId),
    task: {},
    state: { phase: 'Complete', history: [] },
  }));
  await workflow({ projectName: 'Synthetic', sessionId: 'session-a', request: '一つ目の依頼' });
  await workflow({ projectName: 'Synthetic', sessionId: 'session-a', request: '二つ目の依頼' });
  const secondSession = await workflow({ projectName: 'Synthetic', sessionId: 'session-b', request: '別セッションの依頼' });
  const firstSession = await workflow({ projectName: 'Synthetic', sessionId: 'session-a', request: '三つ目の依頼' });
  const firstView = createView(firstSession.conversation);
  const secondView = createView(secondSession.conversation);
  assert.deepEqual(firstView.children.map((entry) => entry.dataset.entryKind), [
    'user_query', 'assistant_report', 'user_query', 'assistant_report', 'user_query', 'assistant_report',
  ]);
  assert.equal(firstView.textContent.includes('session-a の回答'), true);
  assert.equal(firstView.textContent.includes('session-b の回答'), false);
  assert.equal(secondView.children.length, 2);
  assert.equal(secondView.textContent.includes('session-b の回答'), true);
  assert.equal(secondView.textContent.includes('session-a の回答'), false);
});

test('別会話を描画すると以前の回答DOMを破棄して新しい履歴だけを表示する', () => {
  const list = createView({ entries: [
    { kind: 'user_query', body: '一つ目の依頼', response_candidates: [] },
    { kind: 'assistant_report', body: '古い回答', workflow_result: { state: { history: [] } } },
  ] });
  createView({ entries: [{ kind: 'user_query', body: '別セッションの依頼', response_candidates: [] }] }, list);
  assert.deepEqual(list.children.map((entry) => entry.dataset.entryKind), ['user_query']);
  assert.equal(list.textContent.includes('古い回答'), false);
  assert.equal(list.textContent.includes('別セッションの依頼'), true);
});

test('Rendererの会話表示関数は実際の会話entry rendererへ全履歴を渡す', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const render = source.match(/function renderConversation\(conversation\)\s*\{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(render, /currentConversation\s*=\s*conversation/u);
  assert.match(render, /renderConversationEntries\(\{[\s\S]*?listElement:\s*conversationList[\s\S]*?conversation,/u,
    '保存結果を受け取った会話履歴をDOM rendererへ渡してください');
});

test('送信済みユーザークエリパネルは右寄せ、エージェントの各回答パネルは左寄せにする', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const entryPanel = styles.match(/#conversation-entries li\s*\{([^}]*)\}/u)?.[1] ?? '';
  const userPanel = styles.match(/#conversation-entries li\[data-entry-kind="user_query"\]\s*\{([^}]*)\}/u)?.[1] ?? '';
  const assistantReport = styles.match(/#conversation-entries li\[data-entry-kind="assistant_report"\]\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(entryPanel, /justify-self:\s*start;/u,
    'Reporter以外のエージェント回答パネルも左端へ配置してください');
  assert.match(userPanel, /justify-self:\s*end;/u,
    '送信済みユーザークエリのパネルを右端へ配置してください');
  assert.match(userPanel, /width:\s*fit-content;/u, 'ユーザーパネルは内容に合わせた幅を使って右端へ寄せてください');
  assert.match(assistantReport, /justify-self:\s*start;/u, 'Reporter回答パネルを左端へ配置してください');
  assert.match(assistantReport, /align-items:\s*flex-start;/u, '回答ラベルと本文もパネル内で左揃えにしてください');
});
