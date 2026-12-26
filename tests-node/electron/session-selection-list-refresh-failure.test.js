import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createSessionHistoryLoader } from '../../src/electron/session-history-loader.js';
import { setPersistentOperationFeedback } from '../../src/electron/operation-toast.js';

const rendererUrl = new URL('../../src/electron/project-ui.js', import.meta.url);

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

async function createSelectionHarness({ navigationOrigin = null, includeRecentTarget = true,
  refreshCommandApprovals = async () => {}, conversationLoad = async () => ({ entries: [{ type: 'user', content: 'Expected session history' }] }) } = {}) {
  const source = await readFile(rendererUrl, 'utf8');
  const selection = source.match(/async function selectSession\(projectName, session\) \{[\s\S]*?\n\}/u)?.[0];
  const loading = source.match(/function showCommandApprovalLoading\(\) \{[\s\S]*?\n\}/u)?.[0];
  assert.ok(selection, '実RendererのSession選択関数を抽出できること');
  assert.ok(loading, '実Rendererのコマンド承認読み込み表示を抽出できること');
  let renderedConversation = { entries: [{ content: 'Previous session history' }] };
  let loadedConversation = false;
  let renderedSessions = false;
  const pendingSessionRefreshes = [];
  const selectedSessionList = {};
  const sessionBranchMapOpen = { hidden: false };
  const permissionButton = { disabled: true, dataset: {}, textContent: '' };
  const document = { body: {}, dispatchEvent() {} };
  document.querySelector = (selector) => selector === '#session-branch-map-open' ? sessionBranchMapOpen
    : selector === '#conversation-agent-permissions' ? permissionButton : null;
  const focusedControl = (selector, projectName, sessionId) => ({
    dataset: { projectName, sessionId, recentSessionSelect: selector === 'recent' ? sessionId : undefined },
    matches: (value) => value === (selector === 'recent' ? '[data-recent-session-select]' : '[data-session-select]'),
    closest: () => row,
    setAttribute() {},
    focus() { document.activeElement = this; },
  });
  const recentTrigger = focusedControl('recent', 'Project', 'selected');
  const projectTrigger = focusedControl('project', 'Project', 'selected');
  const otherTrigger = { isConnected: true, matches: () => false };
  const recentTarget = focusedControl('recent', 'Project', 'selected');
  const projectTarget = focusedControl('project', 'Project', 'selected');
  document.activeElement = navigationOrigin === 'recent' ? recentTrigger
    : navigationOrigin === 'project' ? projectTrigger : navigationOrigin === 'other' ? otherTrigger : document.body;
  const row = { dataset: { projectName: 'Project' }, querySelector: () => selectedSessionList };
  const control = () => {
    const attributes = new Map();
    return { disabled: false, dataset: {}, value: '', textContent: '', children: [], isConnected: true,
      dispatchEvent() {}, focus() { document.activeElement = this; },
      setAttribute(name, value) { attributes.set(name, value); },
      getAttribute(name) { return attributes.get(name) ?? null; },
      querySelector: () => null,
      replaceChildren(...children) { this.children = children; } };
  };
  const sideChatOpen = control();
  const sandbox = {
    setPersistentOperationFeedback,
    sessionSelectionRevision: 0,
    commandApprovalRefreshRevision: 0,
    commandApprovalTarget: undefined,
    commandApprovalOptions: {},
    renderReactElements() {},
    activeWorkflowSubmittedBodies: new Map(),
    sessionKey: (session) => JSON.stringify([session.projectName, session.id]),
    clearPromptInspection() {},
    setMediaToolsDisabled(disabled) { sandbox.mediaToolsFieldset.disabled = disabled; },
    updateRequestQueuePresentation() {},
    cancelFollowUpSuggestionsForSessionChange: async () => {},
    pendingModelComparison: null,
    temporaryChatDialog: { open: false },
    pendingMessageTranslation: null,
    pendingResponseRefinement: null,
    microphoneAdapter: null,
    capturedMicrophoneMedia: undefined,
    selectedReferenceAttachments: [],
    selectedWorkspaceMediaAttachments: [],
    renderWorkspaceReferenceAttachments() {},
    renderWorkspaceMediaAttachments() {},
    updateWorkspaceMediaAttachmentControls() {},
    workspaceMediaAttachmentStatus: control(),
    workspaceReferenceStatus: control(),
    projectStatus: control(),
    mediaMicrophoneStart: control(), mediaMicrophoneStop: control(), mediaMicrophoneTranscribe: control(),
    cancelPromptAutocomplete() {},
    selectedSession: { projectName: 'Earlier', id: 'earlier', title: 'Earlier session' },
    sessionDraftStore: { set() {}, get: () => '' },
    isSessionWorkflowActive: () => false,
    conversationForm: control(),
    conversationSessionControls: control(),
    workflowStatus: { ...control(), dataset: {} },
    conversationRequest: control(),
    emojiPickerOpen: control(),
    Event: class Event { constructor(type) { this.type = type; } },
    updateProjectGuidance() {},
    getProjectRows: () => [row],
    refreshSessions: () => {
      renderedSessions = true;
      if (document.activeElement !== document.body) document.activeElement.isConnected = false;
      document.activeElement = document.body;
      const request = deferred();
      pendingSessionRefreshes.push(request);
      return request.promise;
    },
    refreshRecentSessions: async () => {
      if (document.activeElement !== document.body) document.activeElement.isConnected = false;
      document.activeElement = document.body;
    },
    refreshConversationRoleplayIcons: async () => {},
    mediaToolResult: control(), mediaToolInsert: control(), mediaToolDiscard: control(), mediaToolStatus: control(),
    selectedSessionStatus: control(),
    commandApprovalStatus: control(),
    projectList: { querySelectorAll: () => [projectTarget] },
    recentSessionList: { querySelectorAll: () => includeRecentTarget ? [recentTarget] : [] },
    document,
    updatePromptAutocompleteAvailability() {},
    mediaToolsFieldset: control(), mediaCaptionRun: control(), mediaTranscriptionRun: control(),
    workspaceReferenceFieldset: control(), conversationSubmit: control(), webSearchOpen: control(),
    sideChatOpen, personalMemoryInsertButton: control(), personalMemoryInsertDialog: { open: false }, commandApprovalList: control(), commandApprovalSave: control(),
    window: { ataraxia: { conversation: { get: async () => {
      loadedConversation = true;
      return conversationLoad();
    } } } },
    renderConversation: (conversation) => { renderedConversation = conversation; },
    refreshCommandApprovals,
    refreshSessionBranchMapAvailability: async () => {},
    translate: (value) => value,
    formatUi: (strings, ...values) => strings.reduce((text, part, index) => text + part + (values[index] ?? ''), ''),
  };
  sandbox.selectedSessionView = { update: (text) => { sandbox.selectedSessionStatus.textContent = text; } };
  sandbox.sessionHistoryLoader = createSessionHistoryLoader({
    render: (conversation) => sandbox.renderConversation(conversation),
    setLoading: (loading) => { sandbox.conversationSubmit.disabled = loading; },
  });
  vm.runInNewContext(`${loading}\n${selection}\nglobalThis.selectSession = selectSession;`, sandbox);
  return { select: sandbox.selectSession, sandbox, selectedSessionList, pendingSessionRefreshes,
    wasConversationLoaded: () => loadedConversation,
    getConversation: () => renderedConversation, wasSessionListRefreshAttempted: () => renderedSessions,
    recentTarget, projectTarget, otherTrigger, sideChatOpen, conversationRequest: sandbox.conversationRequest };
}

test('Session切替直後に旧会話を消し、履歴読込中は送信を無効にする', async () => {
  const pendingConversation = deferred();
  const harness = await createSelectionHarness({ conversationLoad: () => pendingConversation.promise });
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(harness.getConversation(), { entries: [] });
  assert.equal(harness.sandbox.conversationSubmit.disabled, true);
  assert.equal(harness.sandbox.selectedSessionStatus.textContent, 'Project / Selected session');
  harness.pendingSessionRefreshes[0].resolve();
  await new Promise((resolve) => setImmediate(resolve));
  pendingConversation.resolve({ entries: [{ content: 'New history' }] });
  await selection;
  assert.equal(harness.getConversation().entries[0].content, 'New history');
  assert.equal(harness.sandbox.conversationSubmit.disabled, false);
});

test('サイドチャットは選択状態に依存せず対象セッションの会話を読み込む', async () => {
  const source = await readFile(rendererUrl, 'utf8');
  assert.match(source, /openTemporaryChat\('side', createTemporaryChatStateFromConversation\(await window\.ataraxia\.conversation\.get\(projectName, session\.id\)\), trigger\)/u);
  assert.match(source, /conversation: \[action\('side-chat', 'side-chat'/u);
  assert.doesNotMatch(source, /sideChatOpen\.disabled/u);
});
test('Sidebar Session一覧の再取得失敗でも選択Sessionの会話を表示する', async () => {
  const harness = await createSelectionHarness();
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  harness.pendingSessionRefreshes[0].reject(new Error('synthetic sidebar refresh failure'));
  const selectionResult = await selection;

  assert.equal(harness.wasSessionListRefreshAttempted(), true);
  assert.equal(harness.sandbox.selectedSession.id, 'selected');
  assert.equal(harness.wasConversationLoaded(), true);
  assert.equal(harness.getConversation().entries[0].content, 'Expected session history');
  assert.equal(harness.sandbox.selectedSessionStatus.textContent, 'Project / Selected session');
  assert.equal(harness.sandbox.conversationRequest.disabled, false);
  assert.deepEqual([...selectionResult.warnings], ['セッション一覧を読み込めませんでした。']);
});

test('Session切替後のコマンド承認一覧は新Session読込完了まで編集・保存できない', async () => {
  const harness = await createSelectionHarness();
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(harness.sandbox.commandApprovalStatus.textContent, 'コマンド承認を読み込んでいます。');
  assert.equal(harness.sandbox.commandApprovalList.disabled, true);
  assert.equal(harness.sandbox.commandApprovalSave.disabled, true);
  assert.equal(harness.sandbox.commandApprovalList.getAttribute('aria-busy'), 'true');

  harness.pendingSessionRefreshes[0].resolve();
  await selection;
});

test('古い選択SessionのSidebar更新失敗を新しい選択のstatusへ出さない', async () => {
  const harness = await createSelectionHarness();
  const earlierSelection = harness.select('Project', { id: 'earlier', title: 'Earlier selection' });
  await new Promise((resolve) => setImmediate(resolve));
  const currentSelection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));

  harness.pendingSessionRefreshes[1].resolve();
  await currentSelection;
  harness.pendingSessionRefreshes[0].reject(new Error('synthetic stale sidebar refresh failure'));
  await earlierSelection;

  assert.equal(harness.sandbox.selectedSession.id, 'selected');
  assert.equal(harness.sandbox.projectStatus.textContent, '');
  assert.equal(harness.getConversation().entries[0].content, 'Expected session history');
});

test('最近一覧からSessionを選ぶと再描画後も同じ最近項目へfocusを戻す', async () => {
  const harness = await createSelectionHarness({ navigationOrigin: 'recent' });
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  harness.pendingSessionRefreshes[0].resolve();
  await selection;
  assert.equal(harness.sandbox.document.activeElement, harness.recentTarget);
});

test('Project Session一覧から選ぶと再描画後も同じSession項目へfocusを戻す', async () => {
  const harness = await createSelectionHarness({ navigationOrigin: 'project' });
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  harness.pendingSessionRefreshes[0].resolve();
  await selection;
  assert.equal(harness.sandbox.document.activeElement, harness.projectTarget);
});

test('最近一覧の選択Sessionが再描画後の上限外ならProject内の同Session項目へfocusを戻す', async () => {
  const harness = await createSelectionHarness({ navigationOrigin: 'recent', includeRecentTarget: false });
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  harness.pendingSessionRefreshes[0].resolve();
  await selection;
  assert.equal(harness.sandbox.document.activeElement, harness.projectTarget);
});

test('Session選択で起点が破棄された場合は会話Composerへfocusを戻す', async () => {
  const harness = await createSelectionHarness({ navigationOrigin: 'other' });
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  harness.pendingSessionRefreshes[0].resolve();
  await selection;
  assert.equal(harness.otherTrigger.isConnected, false);
  assert.equal(harness.sandbox.document.activeElement, harness.conversationRequest);
});

test('コマンド承認読込中に利用者が移したfocusを遅れて奪い返さない', async () => {
  const pendingApprovals = deferred();
  const harness = await createSelectionHarness({ navigationOrigin: 'recent',
    refreshCommandApprovals: () => pendingApprovals.promise });
  const selection = harness.select('Project', { id: 'selected', title: 'Selected session' });
  await new Promise((resolve) => setImmediate(resolve));
  harness.pendingSessionRefreshes[0].resolve();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(harness.sandbox.document.activeElement, harness.recentTarget,
    '会話描画が終わったら承認一覧の非同期読込を待たずfocusを復帰してください');
  harness.sandbox.document.activeElement = harness.conversationRequest;
  pendingApprovals.resolve();
  await selection;
  assert.equal(harness.sandbox.document.activeElement, harness.conversationRequest,
    '待機中にComposerへ移動したfocusをSession切替完了処理で奪わないでください');
});
