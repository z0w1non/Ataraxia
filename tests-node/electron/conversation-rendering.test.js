import { ConversationRow } from '../../src/electron/react-conversation-row.js';
import { conversationPreviewSource } from '../../src/electron/react-conversation-media-preview.js';
import { createElement } from 'react';
import { readConfigurationSection } from '../configuration-fixture.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createConversationApplication } from '../../src/application/conversation-application.js';
import { createConversationWorkflowApplication } from '../../src/application/conversation-workflow-application.js';
import { appendAssistantReport, createRequestConversation, setConversationRequestStatus } from '../../src/domain/conversation-model.js';
import { projectPendingConversationRequest, projectConversationRows, getConversationDisplayPage, projectConversationRoleHistory, projectWorkflowTimeline, renderConversationEntries as projectConversationEntries, setConversationNarrationState } from '../../src/electron/conversation-entry-renderer.js';
import { createUiDialog } from '../../src/electron/ui-control-catalog.js';
import { inspectConversationExchange } from '../../src/electron/gui-smoke-conversation-checks.js';
import { getConversationMenuAvailability } from '../../src/electron/conversation-menu-availability.js';

const projectUiSource = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const conversationStyleSource = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const electronMainSource = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');

test('Coreと回答のみの完了後も実行したCoreの詳細を表示し、最終回答を重複表示しない', () => {
  const history = [
    { role: 'core', phase: 'Core', status: 'complete', result: { role_text: '工程を選択' } },
    { role: 'answer', phase: 'Report', status: 'complete', result: { role_text: '回答', response_text: 'こんにちは' } },
  ];
  assert.deepEqual(projectConversationRoleHistory({ state: { history } }).map(row => row.body), ['工程を選択']);
  const rows = projectConversationRows({ conversation: { entries: [{ kind: 'assistant_report', body: 'こんにちは',
    workflow_result: { state: { history } } }] }, translate: String, formatUi: String.raw });
  assert.equal(rows[0].workflow.generating, false);
  assert.deepEqual(rows[0].workflow.roleResults.map(row => row.body), ['工程を選択']);
  const view = createView({ entries: [{ kind: 'assistant_report', body: 'こんにちは', workflow_result: { state: { history } } }] });
  const details = panelChildren(view.children[0]).find(child => child.tagName === 'DETAILS');
  assert.equal(details?.children[0].textContent, 'ワークフローの詳細');
  assert.ok(details.children.some(child => child.dataset.workflowRole === 'true'));
  history.splice(1, 0, { role: 'researcher', phase: 'Research', status: 'complete', result: { role_text: '調査結果' } });
  assert.ok(projectConversationRoleHistory({ state: { history } }).some(row => row.body === '調査結果'));
  assert.ok(projectConversationRoleHistory({ state: { history } }).every(row => row.body !== '回答'));
});

test('Coreの詳細は自由記述の誤った目標説明を使わず確定した工程選択を示す', () => {
  const workflow_result = { state: { history: [
    { role: 'core', status: 'complete', result: { role_text: '別の依頼の目標はありません。',
      workflow: { roles: [] }, clarification_questions: [] } },
    { role: 'answer', status: 'complete', result: { response_text: '回答' } }
  ] } };
  const rows = projectConversationRows({ conversation: { entries: [{ kind: 'assistant_report', body: '回答', workflow_result }] },
    translate: String, formatUi: String.raw });
  assert.equal(rows[0].workflow.roleResults[0].body, '専門作業を選択せず、回答へ進みます。');
});

test('保存された対応メディアだけを明示プレビューの対象にする', () => {
  const conversation = { entries: [{ kind: 'user_query', entry_id: 'entry-a', body: '依頼',
    attachments: ['画像/a.PNG', '../secret.wav', 'audio/b.mp3', 'file.svg'] },
  { kind: 'assistant_report', entry_id: 'entry-b', body: '回答', attachments: ['a.png'] }] };
  const rows = projectConversationRows({ conversation, translate: String, formatUi: String.raw });
  assert.deepEqual(rows[0].mediaPreviews, [
    { entryId: 'entry-a', index: 0, path: '画像/a.PNG', kind: 'image' },
    { entryId: 'entry-a', index: 2, path: 'audio/b.mp3', kind: 'audio' },
  ]);
  assert.equal(rows[1].mediaPreviews, undefined);
  assert.equal(conversationPreviewSource({ kind: 'image', mimeType: 'image/png', base64: 'AAAA' }, 'image'), 'data:image/png;base64,AAAA');
  assert.equal(conversationPreviewSource({ kind: 'image', mimeType: 'text/html', base64: 'AAAA' }, 'image'), null);
  assert.equal(conversationPreviewSource({ kind: 'audio', mimeType: 'audio/wav', base64: 'AAAA' }, 'image'), null);
  assert.equal(conversationPreviewSource({ kind: 'video', mimeType: 'video/mp4', base64: 'AAAA' }, 'video'), 'data:video/mp4;base64,AAAA');
});

test('完了した最新回答だけに設定変更案を表示する', () => {
  const proposal = { changes: [{ path: 'gui.font_scale', current: 100, value: 110 }] };
  const conversation = { entries: [{ kind: 'user_query', body: '文字を大きくして' },
    { kind: 'assistant_report', body: '確認してください', workflow_result: { configuration_change_proposal: proposal } }] };
  const options = { conversation, translate: String, formatUi: String.raw };
  assert.deepEqual(projectConversationRows({ ...options, workflowActive: false })[1].settingsProposal, proposal);
  assert.equal(projectConversationRows({ ...options, workflowActive: true })[1].settingsProposal, undefined);
  assert.match(projectUiSource, /workflowActive: Boolean\(selectedSession[\s\S]{0,180}presentationPending !== false/u);
});

test('Electronの会話実行に設定参照を接続する', () => {
  assert.match(electronMainSource, /createAgentWorkflowRuntime\(\{\s*configurationSettingReferenceApplication,/u);
});

test('目標由来の依頼だけを自動依頼として表示する', () => {
  const view = createView({ entries: [
    { kind: 'user_query', body: '自動', metadata: { request_origin: 'goal', goal_revision: 3 } },
    { kind: 'user_query', body: '手動' },
    { kind: 'user_query', body: '不明', metadata: { request_origin: 'goal', goal_revision: -1 } },
  ] });
  const descendants = node => [node, ...node.children.flatMap(descendants)];
  assert.deepEqual(view.children.map(row => descendants(row).some(node => node.dataset.requestOrigin === 'goal')),
    [true, false, false]);
});

test('最後が回答ならスナップショットの有無にかかわらず再回答を表示する', () => {
  const view = createView({ entries: [
    { entry_id: 'q', kind: 'user_query', body: '質問', turn_status: 'completed' },
    { entry_id: 'a', parent_entry_id: 'q', kind: 'assistant_report', body: '回答' },
  ] });
  const descendants = node => [node, ...node.children.flatMap(descendants)];
  assert.ok(descendants(view.children[1]).some(node => node.dataset.regenerateAnswer === 'true'));
});

test('会話外の記録が後続しても最後の回答に再回答を表示する', () => {
  const view = createView({ entries: [
    { entry_id: 'q', kind: 'user_query', body: '質問' },
    { kind: 'assistant_report', parent_entry_id: 'q', body: '回答' },
    { kind: 'system_note', body: '記録' },
  ] });
  const descendants = node => [node, ...node.children.flatMap(descendants)];
  assert.ok(descendants(view.children[1]).some(node => node.dataset.regenerateAnswer === 'true'));
});

test('再回答は実行中だけ無効にし、最後が依頼なら表示しない', () => {
  const entries = [{ entry_id: 'q', kind: 'user_query', body: '質問' },
    { kind: 'assistant_report', parent_entry_id: 'q', body: '回答' }];
  const descendants = node => [node, ...node.children.flatMap(descendants)];
  for (const workflowActive of [true, false]) {
    const view = createView({ entries }, undefined, { workflowActive });
    const button = descendants(view.children[1]).find(node => node.dataset.regenerateAnswer === 'true');
    assert.equal(button.disabled, workflowActive);
  }
  const pending = createView({ entries: [...entries, { kind: 'user_query', body: '次の質問' }] });
  assert.equal(descendants(pending).some(node => node.dataset.regenerateAnswer === 'true'), false);
});

test('直接回答に過去のワークフロー詳細を表示しない', () => {
  const workflow_result = { task: { workflow: { stages: [{ id: 'DirectReport', role: 'reporter' }] } },
    state: { core_replan_history_start: 2, history: [
      { phase: 'Core', role: 'core', status: 'complete', result: { role_text: '過去の計画' } },
      { phase: 'Research', role: 'researcher', status: 'complete', result: { role_text: '過去の調査' } },
      { phase: 'DirectReport', role: 'reporter', status: 'complete', result: { role_text: '報告', response_text: '今回' } },
    ] } };
  assert.deepEqual(projectConversationRoleHistory(workflow_result), []);
  assert.deepEqual(projectWorkflowTimeline(workflow_result).steps, []);
  const view = createView({ entries: [{ kind: 'assistant_report', body: '今回', workflow_result }] });
  assert.equal(panelChildren(view.children[0]).some(child => child.tagName === 'DETAILS'), false);
});

test('通常の詳細も今回の依頼の履歴だけを投影する', () => {
  const result = { state: { core_replan_history_start: 1, history: [
    { phase: 'Old', role: 'core', status: 'complete', result: { role_text: '前回' } },
    { phase: 'New', role: 'researcher', status: 'complete', result: { role_text: '今回' } },
  ] } };
  assert.deepEqual(projectWorkflowTimeline(result).steps.map(step => step.heading), ['researcher']);
  assert.deepEqual(projectConversationRoleHistory(result).map(step => step.body), ['今回']);
});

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
    this.scrollIntoViewCalls = [];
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
  scrollIntoView(options) { this.scrollIntoViewCalls.push(options); }
}

function formatUi(strings, ...values) {
  return strings.reduce((result, part, index) => result + part + (values[index] ?? ''), '');
}

function panelChildren(panel) {
  const layout = panel.children.find((child) => child.className === 'conversation-answer-layout');
  if (!layout) return panel.children;
  const avatar = layout.children.find((child) => child.className === 'conversation-answer-avatar');
  const content = layout.children.find((child) => child.className === 'conversation-answer-content');
  return [...layout.children.filter((child) => child.tagName === 'DETAILS'), ...avatar.children,
    ...content.children.flatMap((child) => child.classNames.has('conversation-quote-source') ? child.children : [child])];
}

function quoteBody(node) {
  if (node.dataset.quoteSourceId) return node;
  return node.children.map(quoteBody).find(Boolean);
}

test('実行前の依頼は本文と添付を保持し、空なら表示しない', () => {
  const model = projectPendingConversationRequest({ body: '依頼本文', referencePaths: ['a.txt'] }, String);
  assert.equal(model.body, '依頼本文');
  assert.equal(model.label, '依頼');
  assert.deepEqual(model.attachments, [{ label: '依頼に添付した参考文書', items: ['参考文書: a.txt'] }]);
  assert.equal(projectPendingConversationRequest({ body: '' }, String), null);
});

test('空の依頼行を表示せず、回答をワークフローとアイコンの区画に配置する', () => {
  const document = { createElement: (tag) => new FakeElement(tag) };
  const list = new FakeElement('ol');
  assert.equal(projectPendingConversationRequest({ body: '' }, String), null);
  renderConversationEntries({ documentRef: document, listElement: list, conversation: { entries: [
    { kind: 'user_query', body: '', timestamp: '2026-12-06T00:00:00Z' },
    { kind: 'assistant_report', body: '回答', timestamp: '2026-12-06T00:00:01Z' },
  ] }, translate: (text) => text, formatUi, createUiDialog: (_doc, tag) => new FakeElement(tag),
    createConversationQuoteSource: (body) => { const node = new FakeElement('div'); node.textContent = body; return node; },
    appendCodeCopyAction: () => {}, roleplayIcons: { character: 'data:image/png;base64,AA==' } });
  assert.equal(list.children.length, 1);
  const layout = list.children[0].children[0];
  assert.equal(layout.className, 'conversation-answer-layout');
  assert.equal(layout.children[0].className, 'conversation-answer-avatar');
  assert.equal(layout.children[0].children[0].dataset.roleplayAvatar, 'character');
  assert.equal(layout.children[1].className, 'conversation-answer-content');
  assert.match(layout.children[1].textContent, /回答/u);
});

test('会話行を描画先へまとめて渡し、描画完了後に末尾へ移動する', () => {
  const document = { createElement: (tag) => new FakeElement(tag) };
  const list = new FakeElement('ol');
  let delivered;
  renderConversationEntries({ documentRef: document, listElement: list, conversation: { entries: [
    { kind: 'user_query', body: '依頼' }, { kind: 'assistant_report', body: '回答' },
  ] }, translate: (text) => text, formatUi, createUiDialog: (_doc, tag) => new FakeElement(tag),
    createConversationQuoteSource: () => new FakeElement('div'), appendCodeCopyAction() {},
    renderRows(items) { delivered = items; list.replaceChildren(...items); },
  });
  assert.deepEqual(delivered.map((item) => item.dataset.entryKind), ['user_query', 'assistant_report']);
  assert.equal(list.children.length, 2);
});

test('依頼行を描画してからワークフローを開始する', () => {
  const start = projectUiSource.indexOf('workflowOperation.presentationPending = true');
  const end = projectUiSource.indexOf('window.ataraxia.conversation.runWorkflow(', start);
  const sequence = projectUiSource.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(sequence, /appendReactPendingConversationRequest/u);
  assert.match(sequence, /requestAnimationFrame/u);
  assert.match(sequence, /workflowOperation\.stopping/u);
});

test('実行履歴の状態と取得済みの時間・再試行・再計画だけを表示用に投影する', () => {
  const result = { task: { roles: [{ id: 'core', display_name: 'Core' }],
    workflow: { stages: [{ id: 'Plan', role: 'core', display_name: '計画' }], waiting_state: 'AwaitUser' } },
  state: { phase: 'AwaitUser', core_replans_this_query: 1, history: [
    { phase: 'Plan', role: 'core', status: 'complete', elapsed_ms: 25, retry_count: 2, retry_reason: 'invalid-json', replan_trigger: true },
    { phase: 'Verify', role: 'verifier', status: 'failed', error_code: 'REJECTED' },
  ] } };
  const timeline = projectWorkflowTimeline(result);
  assert.deepEqual(timeline.steps.map(({ heading, status }) => ({ heading, status })),
    [{ heading: '計画', status: 'complete' }, { heading: 'verifier', status: 'failed' }]);
  assert.equal(timeline.steps[0].elapsedMs, 25);
  assert.equal(timeline.steps[0].retryCount, 2);
  assert.equal(timeline.steps[1].elapsedMs, null);
  assert.equal(timeline.steps[1].retryCount, null);
  assert.equal(timeline.waiting, true);
  assert.equal(timeline.replanCount, 1);
  assert.deepEqual(projectWorkflowTimeline({}), { steps: [], waiting: false, replanCount: null });
});

test('変更確認の保存値は安全な相対パスと識別子だけを表示へ渡す', () => {
  const review = { files: [{ path: 'a.txt', action: 'create', removedLines: 0, addedLines: 1,
    beforeHash: '', afterHash: 'a'.repeat(64), content: 'secret' }], commandIds: ['test'], output: 'secret' };
  const result = { state: { history: [{ role: 'executor', phase: 'Execute', status: 'running', change_review: review }] } };
  const projected = projectWorkflowTimeline(result).steps[0].changeReview;
  assert.equal(projected.files[0].path, 'a.txt');
  assert.doesNotMatch(JSON.stringify(projected), /secret/u);
  review.files[0].path = '../outside';
  assert.equal(projectWorkflowTimeline(result).steps[0].changeReview, undefined);
});

test('完了後は実行状況の中間階層を表示せずロール内容だけを表示する', () => {
  const workflow_result = { task: { workflow: { waiting_state: 'AwaitUser' } }, state: {
    phase: 'AwaitUser', core_replans_this_query: 2, history: [
      { phase: 'Plan', role: 'core', status: 'complete', elapsed_ms: 20, retry_count: 1, result: { role_text: '計画内容' } },
      { phase: 'Verify', role: 'verifier', status: 'failed', error_code: 'REJECTED' },
      { phase: 'Stop', role: 'executor', status: 'failed', cancelled: true },
    ] } };
  const view = createView({ entries: [{ kind: 'assistant_report', body: '回答', workflow_result }] });
  const workflow = panelChildren(view.children[0]).find((child) => child.tagName === 'DETAILS');
  assert.equal(workflow.children.some(child => child.dataset.workflowTimeline), false);
  assert.equal(workflow.children.filter(child => child.dataset.workflowRole === 'true').length, 1);
  assert.doesNotMatch(workflow.textContent, /実行状況|再計画/u);
});

test('所要時間と再試行回数を一行にまとめ、上限不明と無制限を区別する', () => {
  const history = [
    { phase: 'Plan', role: 'core', status: 'complete', elapsed_ms: 25, retry_count: 2, retry_limit: 3, result: { role_text: '計画' } },
    { phase: 'Verify', role: 'verifier', status: 'complete', elapsed_ms: 0, retry_count: 1, retry_limit: -1, result: { role_text: '確認' } },
    { phase: 'Old', role: 'reporter', status: 'complete', retry_count: 0, result: { role_text: '回答以外の要約' } },
  ];
  const view = createView({ entries: [{ kind: 'assistant_report', body: '回答', workflow_result: { state: { history } } }] });
  const workflow = panelChildren(view.children[0]).find(child => child.tagName === 'DETAILS');
  const items = workflow.children.filter(child => child.dataset.workflowRole === 'true');
  const metric = item => item.children[0].children.find(child => child.className === 'conversation-generation-duration');
  assert.equal(metric(items[0]).textContent, '25 ms  2 / 4');
  assert.equal(metric(items[1]).textContent, '0 ms  1 / ∞');
  assert.equal(metric(items[2]).textContent, '0');
});

test('読み上げボタンは同じ要素で停止と開始を切り替える', () => {
  const button = new FakeElement('button');
  setConversationNarrationState(button, true, (text) => text);
  assert.equal(button.dataset.icon, 'stop');
  assert.equal(button.attributes.get('aria-pressed'), 'true');
  setConversationNarrationState(button, false, (text) => text);
  assert.equal(button.dataset.icon, 'volume');
  assert.equal(button.attributes.get('aria-pressed'), 'false');
});

test('キーボード操作可能な会話項目には種別と順番を含む名前を付ける', () => {
  const view = createView({ entries: [
    { kind: 'user_query', body: '質問', response_candidates: [] },
    { kind: 'assistant_report', body: '回答文', response_candidates: [] },
  ] }, new FakeElement('ol'), { translate: (text) => ({ '依頼': 'Request', '回答': 'Answer' })[text] ?? text });
  assert.deepEqual(view.children.map((item) => item.attributes.get('aria-label')), ['Request 1', 'Answer 2']);
  assert.ok(view.children.every((item) => item.tabIndex === 0));
});

test('文脈への包含状態を目のアイコンと支援技術向けの状態で示す', () => {
  const view = createView({ entries: [
    { kind: 'user_query', body: '依頼', included_in_context: true },
    { kind: 'assistant_report', body: '回答', included_in_context: false },
  ] });
  const findVisibility = (element) => element.dataset.setContextVisibilityIndex !== undefined ? element
    : element.children.map(findVisibility).find(Boolean);
  const buttons = view.children.map(findVisibility);
  assert.deepEqual(buttons.map((button) => button.dataset.icon), ['eye', 'eye-off']);
  assert.deepEqual(buttons.map((button) => button.attributes.get('aria-pressed')), ['true', 'false']);
  assert.deepEqual(buttons.map((button) => button.attributes.get('aria-label')),
    ['エージェント文脈から除外', 'エージェント文脈に含める']);
});

test('組み込みロールの見出しは対応するSVGアイコンを表示し未知のロールは表示しない', async () => {
  const contracts = JSON.parse(await readConfigurationSection('role_contracts'));
  const roles = contracts.generic_agent.roles.map(({ id }) => id);
  const view = createView({ entries: [{ kind: 'assistant_report', body: '回答', workflow_result: {
    state: { history: [...roles, 'custom_role'].map((role) => ({ status: 'complete', role, result: { role_text: role } })) },
  } }] });
  const summaries = panelChildren(view.children[0]).find((element) => element.tagName === 'DETAILS').children.filter((element) => element.dataset.workflowRole === 'true')
    .map((details) => details.children[0]);
  assert.deepEqual(summaries.map((summary) => summary.dataset.roleIcon ?? null), [...roles, null]);
  for (const role of roles) {
    assert.match(await readFile(new URL(`../../assets/role-icons/${role}.svg`, import.meta.url), 'utf8'), /<svg\b/u);
    assert.ok(conversationStyleSource.includes(`[data-role-icon="${role}"]`), `${role} のSVG描画規則が必要です`);
  }
  assert.match(electronMainSource, /roleIconsLoaded\.every\(Boolean\)/u);
});

// React部品の構造を偽DOMで検査する。実DOMと破棄はGUIスイートで確認する。
function appendWorkflowTestElements(parent, value) {
  if (value == null || typeof value === 'boolean') return;
  if (Array.isArray(value)) { for (const child of value) appendWorkflowTestElements(parent, child); return; }
  if (value instanceof FakeElement) { parent.append(value); return; }
  if (typeof value === 'string' || typeof value === 'number') { parent._textContent += String(value); return; }
  if (typeof value.type === 'function') { appendWorkflowTestElements(parent, value.type(value.props)); return; }
  const node = new FakeElement(value.type);
  if (value.type === 'details') node.open = false;
  for (const [key, item] of Object.entries(value.props)) {
    if (key === 'className') node.className = item;
    else if (key === 'disabled') node.disabled = item;
    else if (['open', 'tabIndex', 'src', 'alt', 'dateTime'].includes(key)) node[key] = item;
    else if (key === 'icon') node.dataset.icon = item;
    else if (key === 'label') node.setAttribute('aria-label', item);
    else if (key === 'tooltip') node.dataset.tooltip = item;
    else if (key.startsWith('aria-') || key === 'role') node.setAttribute(key, item);
    else if (key.startsWith('data-') && item != null) node.dataset[key.slice(5).replace(/-([a-z])/gu, (_, c) => c.toUpperCase())] = item;
    else if (key === 'ref') continue;
  }
  appendWorkflowTestElements(node, value.props.children);
  value.props.ref?.(node);
  parent.append(node);
}

function renderConversationEntries(options) {
  projectConversationEntries({ ...options, renderRows(rows) {
    const list = new FakeElement('ol');
    for (const model of rows) appendWorkflowTestElements(list, createElement(ConversationRow, {
      model, translate: options.translate, mountQuote(node, body) {
        node.children.find((child) => child.dataset.quoteSourceId)._textContent = body;
      },
    }));
    if (options.renderRows) options.renderRows(list.children);
    else options.listElement.replaceChildren(...list.children);
  } });
}

function createView(conversation, listElement = new FakeElement('ol'), displaySettings = {}) {
  const documentRef = { createElement: (tagName) => new FakeElement(tagName) };
  renderConversationEntries({
    documentRef,
    listElement,
    conversation,
    createUiDialog,
    translate: displaySettings.translate ?? ((text) => text),
    formatUi,
    createConversationQuoteSource: (text) => {
      const body = documentRef.createElement('p');
      body.dataset.quotePrimaryBody = 'true';
      body.textContent = text;
      return body;
    },
    locale: displaySettings.locale,
    timeZone: displaySettings.timeZone,
    autoScroll: displaySettings.autoScroll ?? false,
    reduceMotion: displaySettings.reduceMotion ?? true,
    visibleCount: displaySettings.visibleCount,
    displayOptions: displaySettings.displayOptions,
    roleplayIcons: displaySettings.roleplayIcons,
    workflowActive: displaySettings.workflowActive,
  });
  return listElement;
}

test('表示中の回答のコードコピー操作は一つだけ表示する', () => {
  const body = '\u0060\u0060\u0060js\ncode\n\u0060\u0060\u0060';
  const view = createView({ entries: [
    { entry_id: 'q', kind: 'user_query', body: '依頼', turn_status: 'completed', active_candidate_id: 'a',
      response_candidates: [{ id: 'a', response_text: body }, { id: 'b', response_text: '別の回答' }] },
    { kind: 'assistant_report', parent_entry_id: 'q', body },
  ] });
  const descendants = node => [node, ...node.children.flatMap(descendants)];
  assert.equal(descendants(view).filter(node => node.dataset.copyCodeBlocks === 'true').length, 1);
});

test('回答候補は本文右下の切り替え操作と番号にまとめる', () => {
  const view = createView({ entries: [
    { entry_id: 'q', kind: 'user_query', body: '依頼', turn_status: 'completed', active_candidate_id: 'a',
      response_candidates: [{ id: 'a', response_text: '回答' }, { id: 'b', response_text: '別の回答' }] },
    { kind: 'assistant_report', parent_entry_id: 'q', body: '回答' },
  ] });
  const children = panelChildren(view.children[1]);
  const actions = children.find((child) => child.classNames.has('conversation-actions'));
  const layout = view.children[1].children.find(child => child.classNames.has('conversation-answer-layout'));
  const content = layout.children.find(child => child.classNames.has('conversation-answer-content'));
  const navigation = content.children.find(child => child.classNames.has('conversation-candidate-navigation'));
  assert.equal(navigation.children[1].textContent, '1 / 2');
  assert.equal(navigation.children[0].disabled, true);
  assert.equal(navigation.children[2].dataset.selectCandidateId, 'b');
  assert.equal(actions.children.filter((child) => child.classNames.has('conversation-candidate-actions')).length, 1);
});

test('回答候補の端では対応する方向だけ無効になり、最後の回答以外には切替を出さない', () => {
  for (const [active, count, previous, next] of [['a', '1 / 3', true, false], ['b', '2 / 3', false, false], ['c', '3 / 3', false, true]]) {
    const view = createView({ entries: [
      { entry_id: 'q', kind: 'user_query', body: '依頼', turn_status: 'completed', active_candidate_id: active,
        response_candidates: ['a', 'b', 'c'].map(id => ({ id, response_text: id })) },
      { kind: 'assistant_report', parent_entry_id: 'q', body: active },
    ] });
    const layout = view.children[1].children.find(child => child.classNames.has('conversation-answer-layout'));
    const content = layout.children.find(child => child.classNames.has('conversation-answer-content'));
    const nav = content.children.find(child => child.classNames.has('conversation-candidate-navigation'));
    assert.equal(nav.children[0].disabled, previous);
    assert.equal(nav.children[1].textContent, count);
    assert.equal(nav.children[2].disabled, next);
  }
});

test('実行中と完了後のワークフロー詳細は背景と枠線を持たず、候補番号は時刻と同じ色を使う', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\.conversation-workflow-details,\s*\.conversation-workflow-details \*,\s*\.conversation-pending-workflow,\s*\.conversation-pending-workflow \*\s*\{\s*background:\s*transparent !important;/u);
  assert.match(styles, /\.conversation-workflow-details,\s*\.conversation-workflow-details \*,\s*\.conversation-pending-workflow,\s*\.conversation-pending-workflow \*\s*\{\s*border-color:\s*transparent !important;\s*border-width:\s*0 !important;/u);
  assert.match(styles, /\.conversation-candidate-count\s*\{\s*color:\s*var\(--secondary-text\)/u);
  assert.match(styles, /\.conversation-answer-content:is\(:hover, :focus-within\) \.conversation-candidate-navigation/u);
});

test('最新回答に再生成操作とセッションのプロフィール画像を表示する', () => {
  const view = createView({ entries: [
    { kind: 'user_query', entry_id: 'request', body: '依頼', turn_status: 'completed', active_candidate_id: 'candidate',
      response_candidates: [{ id: 'candidate', manifest: 'manifest', snapshot_revision: 1 }] },
    { kind: 'assistant_report', parent_entry_id: 'request', body: '回答' },
  ] }, undefined, { roleplayIcons: { persona: 'data:persona', character: 'data:character' } });
  assert.equal(view.children[0].children.find((child) => child.dataset.roleplayAvatar === 'persona')?.src, 'data:persona');
  assert.equal(panelChildren(view.children[1]).find((child) => child.dataset.roleplayAvatar === 'character')?.src, 'data:character');
  const actions = panelChildren(view.children[1]).find((child) => child.className === 'conversation-actions');
  assert.ok(actions.children.some((child) => child.dataset.regenerateAnswer === 'true'));
  const withoutSnapshot = createView({ entries: [
    { kind: 'user_query', entry_id: 'request', turn_status: 'completed', active_candidate_id: 'candidate',
      response_candidates: [{ id: 'candidate' }] },
    { kind: 'assistant_report', parent_entry_id: 'request', body: '回答' },
  ] });
  const otherActions = panelChildren(withoutSnapshot.children[1]).find((child) => child.className === 'conversation-actions');
  assert.equal(otherActions.children.some((child) => child.dataset.regenerateAnswer === 'true'), true);
});

test('報告者の最終回答はワークフロー詳細へ重複して表示しない', () => {
  const projected = projectConversationRoleHistory({ state: { history: [
    { status: 'complete', role: 'reporter', result: { role_text: '報告要約', response_text: '最終回答' } },
  ] } });
  assert.equal(projected[0].body, '報告要約');
});

test('最終回答と同じ報告および空白だけの詳細は表示しない', () => {
  const projected = projectConversationRoleHistory({ state: { history: [
    { status: 'complete', role: 'reporter', result: { role_text: '  最終回答  ', response_text: '最終回答' } },
    { status: 'complete', role: 'reviewer', result: { role_text: '   ' } },
    { status: 'complete', role: 'reporter', result: { role_text: '検証の根拠', response_text: '最終回答' } },
  ] } });
  assert.deepEqual(projected.map((entry) => entry.body), ['検証の根拠']);
});

test('表示設定で日時とワークフロー詳細を非表示にしても回答を維持する', () => {
  const view = createView({ entries: [{ kind: 'assistant_report', body: '回答', timestamp: '2026-12-13T00:00:00Z',
    workflow_result: { state: { history: [{ role: 'core', status: 'complete', result: { role_text: '計画' } }] } } }] },
  undefined, { displayOptions: { showWorkflow: false, showAnswerTime: false } });
  assert.match(view.children[0].textContent, /回答/u);
  assert.equal(view.children[0].children.some((child) => child.tagName === 'DETAILS'), false);
  assert.equal(view.children[0].children.some((child) => child.classNames.has('conversation-entry-times')), false);
});

test('依頼パネルへ回答候補本文を表示せず回答側に操作を配置する', () => {
  const view = createView({ entries: [
    { entry_id: 'q1', kind: 'user_query', body: '依頼本文', turn_status: 'completed', active_candidate_id: 'a',
      response_candidates: [{ id: 'a', response_text: '回答本文' }, { id: 'b', response_text: '別の回答' }] },
    { entry_id: 'r1', parent_entry_id: 'q1', kind: 'assistant_report', body: '回答本文' },
  ] });
  assert.doesNotMatch(view.children[0].textContent, /回答本文|別の回答/u);
  assert.match(view.children[1].textContent, /回答本文/u);
  assert.ok(panelChildren(view.children[1]).some((child) => child.className === 'conversation-actions'));
});

test('完了した回答を先に表示し、ワークフロー全体は初期状態で折りたたむ', () => {
  const view = createView({ entries: [{ kind: 'assistant_report', body: 'こんにちは', workflow_result: {
    state: { phase: 'Complete', history: [
      { status: 'complete', role: 'core', result: { role_text: '計画' } },
      { status: 'complete', role: 'reporter', result: { role_text: '報告', response_text: 'こんにちは' } },
    ] },
  } }, { kind: 'assistant_report', body: '直接の回答' }] });
  const [report, plain] = view.children;
  const answerIndex = panelChildren(report).findIndex((child) => child.dataset.quotePrimaryBody === 'true');
  const workflowIndex = panelChildren(report).findIndex((child) => child.tagName === 'DETAILS');
  assert.ok(answerIndex >= 0 && workflowIndex > answerIndex);
  const workflow = panelChildren(report)[workflowIndex];
  assert.equal(workflow.open, false);
  assert.equal(workflow.children[0].textContent, 'ワークフローの詳細');
  const roles = workflow.children.filter((child) => child.dataset.workflowRole === 'true');
  assert.deepEqual(roles.map((role) => role.open), [false, false]);
  assert.deepEqual(roles.map((role) => role.children[0]._textContent), ['core', 'reporter']);
  assert.equal(plain.children.some((child) => child.tagName === 'DETAILS'), false);
});

test('取り込んだ過去の回答候補はsnapshotなしで選択でき、通常の回答には操作を追加しない', () => {
  const view = createView({ entries: [
    { entry_id: 'imported', kind: 'assistant_report', imported: true, body: 'First',
      active_candidate_id: 'first', response_candidates: [
        { id: 'first', response_text: 'First' }, { id: 'second', response_text: 'Second' },
      ] },
    { entry_id: 'local', kind: 'assistant_report', body: 'Local' },
  ] });
  assert.equal(view.children[0].children.some((child) => child.classNames.has('conversation-candidate-options')), false);
  assert.equal(view.children[1].children.some((child) => child.classNames.has('conversation-candidate-options')), false);
});

test('取り込み回答候補は会話項目のコンテキストメニューから選択する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const start = ui.indexOf('function openConversationEntryContextMenu');
  const end = ui.indexOf('function openConversationUserQueryEditor', start);
  const menu = ui.slice(start, end);
  const conversation = { entries: [{ kind: 'assistant_report', imported: true, response_candidates: [{ id: 'a', response_text: '回答' }] }] };
  assert.equal(getConversationMenuAvailability({ kind: 'assistant_report', conversation, index: 0 }).candidates, true);
  assert.equal(getConversationMenuAvailability({ kind: 'assistant_report', conversation: { entries: [{ ...conversation.entries[0], imported: false }] }, index: 0 }).candidates, false);
  assert.match(menu, /if \(available\.candidates\)/u);
  assert.match(menu, /'data-select-candidate-id': candidate\.id/u);
  assert.match(menu, /'data-select-candidate-request-id': entry\.entry_id/u);
  assert.match(menu, /reactRuntime\.ConversationMenuItems/u);
});

test('回答候補の選択はsnapshot付きの場合だけセッション全体を再読込する', () => {
  const start = projectUiSource.indexOf("const selectionButton = event.target.closest");
  const end = projectUiSource.indexOf('const translateButton =', start);
  const flow = projectUiSource.slice(start, end);
  assert.match(flow, /await selectConversationCandidate\(/u);
  const functionStart = projectUiSource.indexOf('async function selectConversationCandidate(');
  const selectionFlow = projectUiSource.slice(functionStart, projectUiSource.indexOf('conversationList.addEventListener', functionStart));
  assert.match(selectionFlow, /if \(selection\.snapshot_stage === 'completed'\) \{\s*await selectSession\(/u);
  const transcriptOnly = selectionFlow.split('} else {')[1];
  assert.match(transcriptOnly, /conversation\.get\(/u);
  assert.match(transcriptOnly, /renderConversation\(conversation, false\)/u);
  assert.doesNotMatch(transcriptOnly, /selectSession\(/u);
});

test('会話の表示範囲を前へ広げても操作は元のentry indexを参照する', () => {
  const conversation = { entries: Array.from({ length: 105 }, (_, index) => ({
    entry_id: `q${index}`, kind: 'user_query', body: `Message ${index}`, response_candidates: [],
  })) };
  const initial = createView(conversation, undefined, { visibleCount: 40 });
  assert.equal(initial.children.length, 40);
  assert.equal(initial.children[0].dataset.entryIndex, '65');
  assert.equal(initial.children[0].children.flatMap((child) => [child, ...child.children])
    .find((child) => child.dataset.branchEntryIndex)?.dataset.branchEntryIndex, '65');
  const expanded = createView(conversation, undefined, { visibleCount: 60 });
  assert.equal(expanded.children.length, 60);
  assert.equal(expanded.children[0].dataset.entryIndex, '45');
  assert.equal(expanded.children.at(-1).dataset.entryIndex, '104');
});

test('最新と過去の回答はどちらもワークフローを閉じて表示する', () => {
  const report = (label) => ({ kind: 'assistant_report', body: label, workflow_result: { state: { history: [
    { status: 'complete', role: 'researcher', result: { role_text: label + ' research' } },
    { status: 'complete', role: 'reporter', result: { role_text: label + ' report', response_text: label } },
  ] } } });
  const view = createView({ entries: [
    { kind: 'user_query', body: 'First question', response_candidates: [] }, report('First'),
    { kind: 'user_query', body: 'Second question', response_candidates: [] }, report('Second'),
  ] });
  assert.equal(view.children[0].children.some((child) => child.tagName === 'STRONG'), false);
  assert.equal(view.children[1].children.some((child) => child.tagName === 'STRONG'), false,
    '回答パネルには可視の回答ラベルを表示しない');
  assert.equal(view.children[1].attributes.get('aria-label'), '回答 2');
  for (const report of [view.children[1], view.children[3]]) {
    const workflow = panelChildren(report).find((child) => child.tagName === 'DETAILS');
    assert.equal(workflow.open, false);
  assert.deepEqual(workflow.children.filter((child) => child.dataset.workflowRole === 'true').map((child) => child.open), [false, false]);
  }
});

test('会話の表示ページは空・全件・不正な件数を扱う', () => {
  assert.deepEqual(getConversationDisplayPage(0, 40), { startIndex: 0, visibleCount: 0, hiddenCount: 0, nextVisibleCount: 0 });
  assert.deepEqual(getConversationDisplayPage(105, 40), { startIndex: 65, visibleCount: 40, hiddenCount: 65, nextVisibleCount: 60 });
  assert.deepEqual(getConversationDisplayPage(105, 100), { startIndex: 5, visibleCount: 100, hiddenCount: 5, nextVisibleCount: 105 });
  assert.throws(() => getConversationDisplayPage(105, -1), RangeError);
  assert.throws(() => getConversationDisplayPage(-1, 40), RangeError);
});

test('ロール履歴は旧形式の見出しとCoreの役割名へフォールバックする', () => {
  const projected = projectConversationRoleHistory({ task: { roles: [{ id: 'core', display_name: '計画担当' }],
    workflow: { stages: [{ id: 'Core', role: 'core', display_name: '段階名' }] } }, state: { history: [
    { status: 'complete', role: 'core', phase: 'Core', result: { role_text: '計画' } },
    { status: 'complete', role: 'reviewer', phase: 'Old', report: { heading: '旧レビュー', body: '確認' } },
    { status: 'running', role: 'reporter', result: { role_text: '未完了' } },
  ] } });
  assert.deepEqual(projected.map(({ heading, body }) => ({ heading, body })), [
    { heading: '計画担当', body: '計画' }, { heading: '旧レビュー', body: '確認' },
  ]);
});

test('履歴の各依頼にローカライズされた分岐アイコンをentry index付きで表示する', () => {
  const conversation = { entries: [
    { entry_id: 'q1', kind: 'user_query', body: '最初の依頼', response_candidates: [] },
    { entry_id: 'a1', kind: 'assistant_report', body: '回答', response_candidates: [] },
    { entry_id: 'q2', kind: 'user_query', body: '次の依頼', response_candidates: [] },
  ] };
  const view = createView(conversation, new FakeElement('ol'), {
    translate: (text) => text === 'この依頼から分岐' ? 'Branch from this request' : text,
  });
  const branchButtons = view.children.flatMap((entry) => entry.children.flatMap((child) => [child, ...child.children]))
    .filter((element) => element.dataset.branchEntryIndex !== undefined);
  assert.equal(branchButtons.length, 2, '履歴内のユーザー依頼ごとに分岐操作を表示する');
  assert.deepEqual(branchButtons.map((button) => button.dataset.branchEntryIndex), ['0', '2'],
    '分岐操作は会話entryの正確なindexを保持する');
  assert.ok(branchButtons.every((button) => button.dataset.icon === 'branch'
    && button.textContent === ''
    && button.attributes.get('aria-label') === 'Branch from this request'
    && button.dataset.tooltip === 'Branch from this request'),
  '分岐操作を文字なしのアイコンとしてローカライズする');
});

test('表示設定に応じて応答後の自動追従を止め、動きを減らす場合は瞬間移動にする', () => {
  const conversation = { entries: [{ entry_id: 'q1', kind: 'user_query', body: '内容を確認', response_candidates: [] }] };
  const notFollowing = createView(conversation, new FakeElement('ol'), { autoScroll: false, reduceMotion: false });
  const reducedMotion = createView(conversation, new FakeElement('ol'), { autoScroll: true, reduceMotion: true });
  const normalMotion = createView(conversation, new FakeElement('ol'), { autoScroll: true, reduceMotion: false });
  const noEntries = createView({ entries: [] }, new FakeElement('ol'), { autoScroll: true, reduceMotion: false });
  assert.deepEqual(notFollowing.lastElementChild.scrollIntoViewCalls, [], '自動追従が無効ならスクロールしない');
  assert.deepEqual(reducedMotion.lastElementChild.scrollIntoViewCalls, [{ block: 'end', behavior: 'instant' }],
    '動き軽減時は即時に最新項目へ移動する');
  assert.deepEqual(normalMotion.lastElementChild.scrollIntoViewCalls, [{ block: 'end', behavior: 'smooth' }],
    '通常時は滑らかに最新項目へ移動する');
  assert.deepEqual(noEntries.scrollIntoViewCalls, [], '会話項目がない場合はスクロール先がない');
});

test('ユーザー依頼と回答のtimestampは端末timezoneで表示し、保存UTC文字列をそのまま保持する', async () => {
  const { formatConversationTimestamp } = await import('../../src/presentation/conversation-timestamp.js');
  const timestamp = '2026-12-04T10:00:00Z';
  const conversation = { entries: [
    { entry_id: 'request', kind: 'user_query', body: '質問', timestamp },
    { entry_id: 'report', kind: 'assistant_report', body: '回答', timestamp },
  ] };
  const view = createView(conversation, new FakeElement('ol'), { locale: 'en-GB', timeZone: 'Asia/Tokyo' });
  const times = view.children.map((entry) => panelChildren(entry).find((child) => child.classNames.has('conversation-entry-times'))?.children
    .find((child) => child.tagName === 'TIME'));
  assert.equal(times.length, 2);
  assert.ok(times.every((time) => time.dateTime === timestamp && time.textContent === formatConversationTimestamp(timestamp,
    { locale: 'en-GB', timeZone: 'Asia/Tokyo' }) && time.textContent.includes('19:00')));
  assert.ok(conversation.entries.every((entry) => entry.timestamp === timestamp));
});

test('展開したロール結果は個別のUTC保存時刻を端末timezoneで表示する', async () => {
  const { formatConversationTimestamp } = await import('../../src/presentation/conversation-timestamp.js');
  const roleTimestamp = '2026-12-04T10:30:00Z';
  const conversation = { entries: [{ entry_id: 'report', kind: 'assistant_report', body: '回答',
    timestamp: '2026-12-04T11:00:00Z', workflow_result: { state: { history: [{ phase: 'research', role: 'Researcher',
      status: 'complete', timestamp: roleTimestamp, elapsed_ms: 1234, result: { role_text: '根拠' } }] } } }] };
  const view = createView(conversation, new FakeElement('ol'), { locale: 'en-GB', timeZone: 'Asia/Tokyo' });
  const roleDetails = panelChildren(view.children[0]).find((child) => child.tagName === 'DETAILS').children.find((child) => child.tagName === 'DETAILS');
  const roleTime = roleDetails?.children[0].children.find((child) => child.className === 'conversation-generation-duration');
  assert.ok(roleTime, 'ロール結果の生成時間を表示する');
  assert.equal(roleTime.textContent, '1 s');
  assert.ok(!roleDetails.children.some((child) => child.tagName === 'TIME'));
  assert.equal(conversation.entries[0].workflow_result.state.history[0].timestamp, roleTimestamp,
    '保存されたロール結果時刻を変更しない');
});

test('会話コンテキストメニューは最新完了依頼の回答をsnapshotの有無によらず再生成する', () => {
  const menuStart = projectUiSource.indexOf('function openConversationEntryContextMenu');
  const menuEnd = projectUiSource.indexOf('function confirmConversationDeletion(', menuStart);
  const menu = projectUiSource.slice(menuStart, menuEnd);
  const entries = [{ kind: 'user_query', entry_id: 'q', turn_status: 'completed' }, { kind: 'assistant_report', parent_entry_id: 'q' }];
  const check = (index) => getConversationMenuAvailability({ kind: 'user_query', conversation: { entries }, index, selected: 'session' }).regenerate;
  assert.equal(check(0), true, '最後が回答の最新依頼に再生成を出す');
  entries.push({ kind: 'user_query', entry_id: 'new' });
  assert.equal(check(0), false);
  assert.match(menu, /if \(available\.regenerate\)/u);
  assert.ok(!menu.includes('activeCandidate?.manifest'), 'snapshotがない旧回答も再生成できる');
  assert.ok(menu.includes('pendingConversationRegeneration = { entryIndex: index, requestId: entry.entry_id')
    && menu.includes('conversationForm.requestSubmit()'), '同じ依頼IDを指定して再生成する');
  assert.ok(menu.includes("removeConversationMenu(button.closest('[data-conversation-entry-context-menu=\"true\"]'))"),
    '再生成を選択したら重なったままのコンテキストメニューを閉じる');
  assert.ok(/regeneration \? \{ entryIndex: regeneration\.entryIndex, requestId: regeneration\.requestId,[\s\S]{0,180}expectedBody: regeneration\.expectedBody/u.test(projectUiSource), '再生成識別子をworkflow IPCに渡す');
  assert.ok(projectUiSource.includes('if (!regeneration && !queuedItem && !continueReporter && conversationRequest.value === body)')
    && projectUiSource.includes('draft: conversationRequest.value'), '再生成は既存の未送信Composer下書きを消さない');
  assert.ok(/:is\(\.project-context-menu, \.conversation-entry-context-menu\) button\[data-icon="refresh"\]::before\s*\{[^}]*refresh\.svg/u.test(conversationStyleSource), '再生成メニューに共有SVGを使う');
  const rollbackPort = electronMainSource.slice(electronMainSource.indexOf('restoreRegeneratedExecution:'), electronMainSource.indexOf('onSnapshotWarning:', electronMainSource.indexOf('restoreRegeneratedExecution:')));
  assert.ok(rollbackPort.includes('conversationApplication.restoreConversation')
    && rollbackPort.includes("stage: 'completed'") && rollbackPort.includes('previousCandidateId'),
  'Electron Composition rootは会話全体と直前の回答snapshotを復元する');
});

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
    async setUserQuery(projectName, sessionId, entryIndex, expectedBody, body) {
      const conversation = structuredClone(getSaved(projectName, sessionId));
      const entry = conversation.entries[entryIndex];
      if (entry?.kind !== 'user_query' || entry.body !== expectedBody) {
        throw Object.assign(new Error('Conversation entry changed.'), { code: 'CONVERSATION_ENTRY_CHANGED' });
      }
      entry.body = body;
      return save(projectName, sessionId, conversation);
    },
  };
  const conversationApplication = createConversationApplication(store);
  const workflow = createConversationWorkflowApplication({ conversationApplication, executeWorkflow: runWorkflow, now: () => 0 });
  return { workflow, getSaved };
}

test('バックエンド生成回答とReporterを含む各role結果を会話DOMへ順番どおり描画する', async () => {
  const generatedAnswer = '合成バックエンド回答: 処理が完了しました。';
  const roleHistory = [
    { phase: 'Research', role: 'researcher', status: 'complete', result: { role_text: '根拠を調査しました。' } },
    { phase: 'Planning', role: 'planner', status: 'running', result: { role_text: '未完了の段階です。' } },
    { phase: 'Review', role: 'reviewer', status: 'complete', result: { role_text: '内容を検証しました。' } },
    { phase: 'Report', role: 'reporter', status: 'complete', result: { role_text: '最終結果をまとめました。', response_text: generatedAnswer } },
  ];
  const { workflow } = setupConversation(async () => ({
    complete: true,
    response_text: generatedAnswer,
    task: { goal: '結果を生成する', roles: [{ id: 'reporter', display_name: '報告者' }], workflow: { stages: [
      { id: 'Research', role: 'researcher', display_name: '根拠を調査しています' },
      { id: 'Review', role: 'reviewer', display_name: '変更を確認しています' },
      { id: 'Report', role: 'reporter', display_name: '回答をまとめています' },
    ] } },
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
  assert.equal(quoteBody(request)?.textContent, '回答を作成してください');
  assert.equal(panelChildren(report).find((child) => child.dataset.quotePrimaryBody)?.textContent, generatedAnswer,
    '生成されたresponse_textを回答の表示本文へ反映してください');
  const candidateRow = panelChildren(report).find((child) => child.classNames.has('conversation-candidate'));
  assert.equal(candidateRow, undefined, '回答候補本文を重複表示しないでください');
  assert.equal(request.children.some((child) => child.classNames.has('conversation-candidate')), false);
  const roleDetails = panelChildren(report).find((child) => child.tagName === 'DETAILS').children.filter((child) => child.dataset.workflowRole === 'true');
  assert.deepEqual(roleDetails.map((details) => details.children[0]._textContent),
    ['根拠を調査しています', '変更を確認しています', '回答をまとめています'], '完了したrole結果を段階名で実行順に並べてください');
  assert.deepEqual(roleDetails.map((details) => quoteBody(details.children[1])?.textContent),
    ['根拠を調査しました。', '内容を検証しました。', '最終結果をまとめました。'],
    '各roleのrole_textを対応する展開項目に描画してください');
  assert.deepEqual(roleDetails.map((details) => details.open), [false, false, false], 'ロール結果は初期状態で閉じてください');
  assert.deepEqual(roleDetails.map((details) => details.children[1].dataset.tokenCountBody),
    roleDetails.map((details) => quoteBody(details.children[1])?.textContent), '表示したロール本文をトークン計測へ渡してください');
});

test('会話項目メニューから開く依頼編集dialogは保存済み本文をIPC経由で更新する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const editor = ui.slice(ui.indexOf('function openConversationUserQueryEditor('), ui.indexOf('let messageTokenCountBusy'));
  const menu = ui.slice(ui.indexOf('function openConversationEntryContextMenu('), ui.indexOf('function openConversationUserQueryEditor('));
  const conversation = { entries: [{ kind: 'user_query' }] };
  const check = () => getConversationMenuAvailability({ kind: 'user_query', conversation, index: 0, selected: 'session' }).edit;
  assert.equal(check(), true);
  conversation.import_metadata = {};
  assert.equal(check(), false, '取り込み会話は編集しない');
  assert.match(menu, /if \(available\.edit\)/u);
  assert.match(menu, /openConversationUserQueryEditor\(item, index, item\.dataset\.tokenCountBody \?\? '', button\)/u,
    '編集操作に実対象と読み込み時の本文を渡してください');
  assert.ok(editor.indexOf('dialogLayer.append(dialog)') >= 0
    && editor.indexOf('dialog.showModal()') > editor.indexOf('dialogLayer.append(dialog)'),
  '編集フォームを共有dialog layerのmodalとして表示してください');
  assert.match(editor, /window\.ataraxia\.conversation\.setUserQuery\(session\.projectName, session\.id,[\s\S]{0,120}entryIndex, expectedBody, editor\.value\)/u,
    '対象indexと読込時本文を伴ってIPCへ保存してください');
  assert.match(editor, /currentConversation = updated;\s*renderConversation\(updated\)/u,
    '保存後に返却された永続会話を画面へ再描画してください');
  assert.match(editor, /dialog\.addEventListener\('close',[\s\S]{0,100}removeReactDialog\(dialog\)/u,
    'dialogを閉じたらReact描画を解除してDOMから除去してください');
});

test('回答の時刻行には選択中候補の生成時間を時刻の後に表示する', () => {
  const first = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const second = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
  const conversation = { entries: [{ entry_id: 'request', kind: 'user_query', body: '質問', timestamp: '2026-12-13T00:00:00Z',
    active_candidate_id: second, response_candidates: [
      { id: first, response_text: '先の回答', generation_metadata: { elapsed_ms: 11 } },
      { id: second, response_text: '現在の回答', generation_metadata: { elapsed_ms: 22 } },
    ] }, { entry_id: 'answer', parent_entry_id: 'request', kind: 'assistant_report', body: '回答', timestamp: '2026-12-13T00:01:00Z' }] };
  const renderTimes = (value, displayOptions) => panelChildren(createView(value, undefined, { displayOptions }).children[1])
    .find((child) => child.classNames.has('conversation-entry-times'))?.children;
  const selectedSecond = renderTimes(conversation);
  assert.deepEqual(selectedSecond.map((child) => child.tagName), ['TIME', 'SMALL']);
  assert.equal(selectedSecond[1].textContent, '22 ms');
  conversation.entries[0].active_candidate_id = first;
  assert.equal(renderTimes(conversation, { showAnswerTime: false })[0].textContent, '11 ms');
  assert.deepEqual(renderTimes(conversation, { showDuration: false }).map((child) => child.tagName), ['TIME']);
});

test('会話の候補操作と読み上げは意味に対応したアイコンと名前を持つ', () => {
  const view = createView({ entries: [
    { entry_id: 'q', kind: 'user_query', body: '質問', turn_status: 'completed', active_candidate_id: 'a',
      response_candidates: [{ id: 'a', response_text: '回答', manifest: 'base', snapshot_revision: 1, is_favorite: true }] },
    { entry_id: 'r', parent_entry_id: 'q', kind: 'assistant_report', body: '回答' },
  ] });
  const descendants = (element) => [element, ...element.children.flatMap(descendants)];
  const buttons = descendants(view).filter((element) => element.tagName === 'BUTTON');
  for (const [key, icon] of [['favoriteCandidateId', 'star-filled'],
    ['followUpCandidateId', 'dialog-question'],
    ['compareModelsRequestId', 'compare-text'], ['narrateEntryIndex', 'volume']]) {
    const button = buttons.find((item) => Object.hasOwn(item.dataset, key));
    assert.ok(button, key);
    assert.equal(button.dataset.icon, icon, key);
    assert.ok(button.classNames.has('icon-button'), key);
    assert.ok(button.attributes.get('aria-label'), key);
    assert.ok(button.dataset.tooltip, key);
    assert.equal(button.textContent, '', key);
  }
});

test('依頼と回答には編集と末尾の削除操作を表示する', () => {
  const view = createView({ entries: [
    { entry_id: 'q', kind: 'user_query', body: '依頼' },
    { parent_entry_id: 'q', kind: 'assistant_report', body: '回答' },
  ] });
  for (const [index, item] of view.children.entries()) {
    const actions = panelChildren(item).find((child) => child.classNames.has('conversation-actions'));
    const buttons = actions.children.filter((child) => child.dataset.conversationEntryAction);
    assert.deepEqual(buttons.map((button) => button.dataset.conversationEntryAction), ['edit', 'delete']);
    assert.ok(buttons.every((button) => button.dataset.conversationEntryIndex === String(index)));
  }
});

test('会話操作のアイコンは共有SVGへ結び付く', async () => {
  for (const icon of ['star', 'star-filled', 'volume', 'checkbox-checked', 'checkbox-unchecked',
    'dialog-file', 'dialog-question', 'compare-text', 'edit-last']) {
    const style = 'icon-button';
    assert.ok(conversationStyleSource.includes(`.${style}[data-icon="${icon}"]::before`));
    assert.ok(conversationStyleSource.includes(`assets/ui-icons/${icon}.svg`));
    assert.match(await readFile(new URL(`../../assets/ui-icons/${icon}.svg`, import.meta.url), 'utf8'), /<svg\b/u);
  }
});

test('完了snapshot receives the same generation metadata that is saved to its response candidate', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const capture = source.match(/captureCompletedSnapshot:\s*async\s*\(\{[^}]*generationMetadata[^}]*\}\)\s*=>\s*\{[\s\S]*?\r?\n\s*\},\r?\n\s*\w+:/u)?.[0] ?? '';
  assert.match(capture, /generationMetadata/u, 'completed snapshot callback must receive the candidate metadata');
  assert.match(capture, /saveTurnSnapshot\(\{[^}]*stage:\s*'completed'[\s\S]*?generationMetadata\s*\}/u,
    'completed snapshot store must persist the same duration metadata');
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
  assert.equal(quoteBody(view.children[0])?.textContent, '調査してください');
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

test('依頼に添付した画像・音声のworkspaceパスを会話履歴へ表示する', () => {
  const view = createView({ entries: [{ entry_id: 'q1', kind: 'user_query', body: '内容を確認',
    attachments: ['images/cover.png', 'audio/clip.wav'] }] });
  const item = view.children[0];
  const mediaList = item.children.find((child) => child.tagName === 'UL'
    && child.attributes.get('aria-label') === '依頼に添付したメディア');
  assert.ok(mediaList);
  assert.deepEqual(mediaList.children.map((entry) => entry.textContent), ['メディア: images/cover.png', 'メディア: audio/clip.wav']);
});

test('Composerはprofile対応形式だけを選択し、選択したメディアをWorkflowと順番待ちへ渡す', async () => {
  const [html, source] = await Promise.all([
    readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  ]);
  assert.match(html, /id="conversation-attachment-pick"[^>]*data-icon="add"/u);
  assert.match(source, /activeModelInputMediaTypes\.includes\(file.kind\)/u);
  assert.ok(source.includes('mediaPaths: selectedWorkspaceMediaAttachments.map'));
  assert.ok(source.includes('submittedMediaPaths.length ? submittedMediaPaths'));
  assert.match(source, /const attachment = \{ path: file.path, mime_type: file.media.mime_type, byte_length: file.media.byte_length \}/u,
    'Rendererには選択パスと型情報だけを保持してください');
});

test('Rendererの会話表示関数は元の履歴と表示件数をentry rendererへ渡す', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const render = source.match(/function renderConversation\(conversation,[^)]*\)\s*\{[\s\S]*?\n\}/u)?.[0] ?? '';
  assert.match(render, /currentConversation\s*=\s*conversation/u);
  assert.match(render, /renderConversationEntries\(\{[\s\S]*?listElement:\s*conversationList[\s\S]*?conversation,/u,
    '保存結果を受け取った会話履歴をDOM rendererへ渡してください');
  assert.match(render, /visibleCount:\s*page.visibleCount/u);
  assert.match(render, /conversationLoadEarlier.hidden\s*=\s*page.hiddenCount === 0/u);
});

test('送信済みユーザークエリパネルは右寄せ、エージェントの各回答パネルは左寄せにする', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const list = styles.match(/#conversation-entries\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(list, /width:\s*100%/u, '会話一覧はパネル全幅を使う');
  const entryPanel = styles.match(/#conversation-entries > li\s*\{([^}]*)\}/u)?.[1] ?? '';
  const userPanel = styles.match(/#conversation-entries > li\[data-entry-kind="user_query"\]\s*\{([^}]*)\}/u)?.[1] ?? '';
  const assistantReport = styles.match(/#conversation-entries > li:is\(\[data-entry-kind="assistant_report"\], \[data-stream-preview\]\)\s*\{([^}]*)\}/u)?.[1] ?? '';
  assert.match(entryPanel, /justify-self:\s*start;/u,
    'Reporter以外のエージェント回答パネルも左端へ配置してください');
  assert.match(userPanel, /justify-self:\s*end;/u,
    '送信済みユーザークエリのパネルを右端へ配置してください');
  assert.match(userPanel, /width:\s*fit-content;/u, 'ユーザーパネルは内容に合わせた幅を使って右端へ寄せてください');
  assert.match(userPanel, /align-items:\s*flex-start;/u, '依頼パネルの内容は左端へ揃えてください');
  assert.match(userPanel, /text-align:\s*left;/u, '依頼本文は左揃えにしてください');
  assert.match(assistantReport, /justify-self:\s*start;/u, 'Reporter回答パネルを左端へ配置してください');
  assert.match(assistantReport, /align-items:\s*flex-start;/u, '回答本文をパネル内で左揃えにしてください');
});

test('会話一覧が中央に縮んでいる場合はパネルの配置検査を失敗させる', () => {
  const originalDocument = globalThis.document;
  const originalStyle = globalThis.getComputedStyle;
  const rect = (left, right, top = 0) => ({ left, right, top, width: right - left, height: 30 });
  const entry = (kind, text, bounds) => ({ dataset: { entryKind: kind }, textContent: text,
    getBoundingClientRect: () => bounds, getClientRects: () => [bounds] });
  const entries = [entry('user_query', 'request', rect(500, 800)), entry('assistant_report', 'answer', rect(200, 800, 40))];
  let listBounds = rect(200, 800);
  const panel = { getBoundingClientRect: () => rect(0, 1000) };
  try {
    globalThis.document = { querySelectorAll: () => entries, querySelector: (selector) => selector === '#conversation-panel'
      ? panel : { getBoundingClientRect: () => listBounds } };
    globalThis.getComputedStyle = () => ({ paddingLeft: '10px', paddingRight: '10px', borderLeftWidth: '1px', borderRightWidth: '1px' });
    assert.equal(inspectConversationExchange('request', 'answer').requestAligned, false);
    assert.equal(inspectConversationExchange('request', 'answer').answerAligned, false);
    listBounds = rect(11, 989);
    entries[0].getBoundingClientRect = () => rect(500, 989);
    entries[1].getBoundingClientRect = () => rect(11, 800, 40);
    assert.equal(inspectConversationExchange('request', 'answer').requestAligned, true);
    assert.equal(inspectConversationExchange('request', 'answer').answerAligned, true);
  } finally {
    globalThis.document = originalDocument;
    globalThis.getComputedStyle = originalStyle;
  }
});

test('生成中と確定後の回答は同じ左端と余白を使う', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const shared = styles.match(/#conversation-entries > li:is\(\[data-entry-kind="assistant_report"\], \[data-stream-preview\]\)\s*\{([^}]*)\}/u)?.[1] ?? '';
  for (const rule of [/justify-self:\s*start/u, /margin-inline-end:\s*auto/u, /padding:\s*0/u, /border:\s*0/u]) assert.match(shared, rule);
  assert.match(ui, /preview\.dataset\.streamPreview = 'true'/u);
  assert.match(ui, /layout\.className = 'conversation-answer-layout'/u);
  assert.match(ui, /content\.append\(status, body\)/u);
  assert.match(ui, /spinner\.className = 'conversation-answer-spinner'/u);
  assert.match(ui, /spinner\.setAttribute\('aria-hidden', 'true'\)/u);
  assert.match(ui, /querySelector\('\.conversation-answer-generating'\)\?\.remove\(\)/u);
  assert.match(styles, /\.conversation-answer-spinner::before\s*\{[^}]*animation:\s*workflow-spin/su);
});

test('削除は末尾の会話項目操作メニューの直前に置く', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  const row = await readFile(new URL('../../src/electron/react-conversation-row.js', import.meta.url), 'utf8');
  assert.match(styles, /\.conversation-actions \[data-conversation-entry-action="delete"\]\s*\{\s*order:\s*90/u);
  assert.match(styles, /\.conversation-actions \[data-conversation-actions-trigger\]\s*\{\s*order:\s*100/u);
  assert.match(row, /element\(ConversationActions,[\s\S]*?'data-conversation-actions-trigger'/u);
});

test('パネルの展開操作はスクロール中も境界の同じ高さに留まる', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /\.workspace-boundary\s*\{[^}]*position:\s*sticky;\s*top:\s*0;\s*height:\s*100vh/su);
  assert.match(styles, /\.workspace-details\s*\{[^}]*box-sizing:\s*border-box/su);
  assert.match(styles, /\.drawer-toggle\s*\{[^}]*position:\s*sticky;\s*top:\s*1rem/su);
});
