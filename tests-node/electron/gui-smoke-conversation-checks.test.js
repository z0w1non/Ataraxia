import test from 'node:test';
import { inspectCommandPolicy } from '../../src/electron/gui-smoke-command-policy.js';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createGuiSmokeConversationChecks, inspectConversationExchange, inspectReporterContinuation, inspectFollowUpInsertion, inspectPromptInspection, inspectConversationBranch, inspectModelComparison } from '../../src/electron/gui-smoke-conversation-checks.js';

test('モデル比較は別セッションや描画待ちの画面で操作を開始しない', async () => {
  for (const selectedId of ['other', 'target']) {
    let clock = 0;
    let clicked = false;
    const button = { dataset: { sessionId: selectedId }, getAttribute: () => 'true', click() { clicked = true; } };
    const row = { dataset: { projectName: 'Project' }, querySelector: () => null, querySelectorAll: () => [button] };
    const document = {
      querySelectorAll: () => [row],
      querySelector(selector) {
        if (selector.includes('conversation-entries button')) return { click() { clicked = true; } };
        if (selector === '#conversation-entries') return { getAttribute: () => 'true' };
        throw new Error('Unexpected selector: ' + selector);
      },
    };
    await assert.rejects(runInNewContext('(' + inspectModelComparison.toString() + ')("Project", "target", {}, waitForDom)',
      { document, Date: { now: () => (clock += 2000) }, waitForDom: async (predicate) => Boolean(predicate()) }),
    /Model comparison target is not ready/u);
    assert.equal(clicked, false);
  }
});

test('分岐検査は親と候補を照合し元セッションへの復帰を確認する', async () => {
  for (const parent of ['original', 'other']) {
    let branched = false;
    let selected = 'original';
    let clock = 0;
    const calls = [];
    const original = { dataset: { sessionId: 'original' }, click() { selected = 'original'; calls.push('restore'); } };
    const child = { dataset: { sessionId: 'child' } };
    const row = { dataset: { projectName: 'Project' },
      querySelectorAll: () => branched ? [original, child] : [original],
      querySelector: () => selected === 'original' ? original : child };
    const branch = { closest: () => ({ querySelector: () => ({ textContent: 'request' }) }),
      click() { branched = true; selected = 'child'; calls.push('branch'); } };
    const document = { querySelectorAll(selector) {
      if (selector.includes('data-branch-entry-index')) return [branch];
      if (selector.includes('data-project-name')) return [row];
      throw new Error('Unexpected selector: ' + selector);
    } };
    const window = { ataraxia: {
      conversation: { async get(project, session) {
        calls.push(['get', project, session]);
        return { entries: [{ kind: 'user_query', body: 'request', active_candidate_id: 'candidate' }] };
      } },
      sessions: { async list(project) {
        calls.push(['list', project]);
        return branched ? [{ id: 'original' }, { id: 'child', parent_session_id: parent }] : [{ id: 'original' }];
      } },
      models: { async getSessionParameterPreset(project, session) { calls.push(['preset', project, session]); return 'preset'; } },
    } };
    const result = await runInNewContext('(' + inspectConversationBranch.toString() + ')("Project", "original", "request", "Title")',
      { document, window, Date: { now: () => (clock += 1000) }, setTimeout: (callback) => callback() });
    assert.equal(result.branchCreated, parent === 'original');
    assert.equal(result.branchSourceCandidateId, 'candidate');
    if (parent === 'original') {
      assert.equal(result.branchSessionId, 'child');
      assert.equal(result.originalSelectionRestored, true);
      assert.deepEqual(calls, [['get', 'Project', 'original'], ['list', 'Project'], 'branch',
        ['list', 'Project'], ['preset', 'Project', 'child'], 'restore']);
    } else {
      assert.equal(result.branchSessionId, '');
      assert.equal(calls.some((call) => Array.isArray(call) && call[0] === 'preset'), false);
    }
  }
});

test('プロンプト検査は送信内容を読み取り専用で表示し閉じた後に破棄する', async () => {
  const dialog = { open: false };
  const output = { readOnly: true, value: 'Synthetic request completion_request' };
  const toggle = { checked: true };
  const controls = {
    '#prompt-inspection-open': { hidden: false, click() { dialog.open = true; } },
    '#prompt-inspection-dialog': dialog, '#prompt-inspection-output': output,
    '#prompt-inspection-enabled': toggle,
    '#prompt-inspection-close': { click() { dialog.open = false; output.value = '';
      controls['#prompt-inspection-open'].hidden = true; } },
  };
  const result = await runInNewContext('(' + inspectPromptInspection.toString() + ')("Synthetic request", waitForDom)',
    { document: { querySelector: (selector) => controls[selector] }, waitForDom: async (predicate) => Boolean(predicate()) });
  assert.equal(result.passed, true);
  assert.equal(result.details.discarded, true);
  assert.equal(output.value, '');
});

test('追加質問候補の挿入は下書きだけを変え会話を保存しない', async () => {
  const input = { value: '', dispatchEvent() {} };
  const dialog = { open: false, getAttribute: () => 'follow-up-title' };
  const insert = { disabled: true, click() { input.value = 'candidate'; dialog.open = false; } };
  const option = { click() { insert.disabled = false; } };
  const opener = { click() { dialog.open = true; } };
  const document = { activeElement: input, querySelector(selector) {
    return ({ '#conversation-request': input, '#follow-up-dialog': dialog, '#follow-up-insert': insert,
      '#follow-up-options button': option })[selector] ?? null;
  }, querySelectorAll(selector) { return selector.includes('follow-up-entry-index') ? [opener] : [{}]; } };
  const window = { ataraxia: { conversation: { get: async () => ({ entries: [{ kind: 'user_query', body: 'original' }] }) } } };
  const result = await runInNewContext('(' + inspectFollowUpInsertion.toString() + ')("P", "session-a", "candidate", waitForDom)',
    { document, window, Event, waitForDom: async (predicate) => Boolean(predicate()) });
  assert.equal(result.passed, true);
  assert.equal(result.details.conversationUnchanged, true);
  assert.equal(input.value, '');
});

test('回答継続は依頼と候補を増やさず本文だけを延長する', async () => {
  const entries = [{ kind: 'user_query', entry_id: 'q', active_candidate_id: 'c',
    response_candidates: [{ id: 'c', response_text: 'answer' }] },
    { kind: 'assistant_report', entry_id: 'a', body: 'answer' }];
  const rows = [{ dataset: { entryKind: 'assistant_report', tokenCountBody: 'answer' } }];
  const input = { value: '', dispatchEvent() { button.disabled = Boolean(this.value); } };
  const button = { disabled: false, click() {
    entries[0].response_candidates[0].response_text += ' next';
    entries[1].body += ' next'; rows[0].dataset.tokenCountBody = entries[1].body;
  } };
  const list = { querySelectorAll: () => rows };
  const document = { querySelector: selector => selector === '#conversation-request' ? input
    : selector === '#continue-reporter' ? button : selector === '#conversation-entries' ? list : null };
  const window = { ataraxia: { conversation: { get: async () => ({ entries: structuredClone(entries) }), canContinueReporter: async () => true } } };
  const result = await runInNewContext('(' + inspectReporterContinuation.toString() + ')("P", "session-a", "continue", waitForDom)',
    { document, window, Event, waitForDom: async predicate => Boolean(predicate()) });
  assert.equal(result.passed, true);
  assert.equal(result.details.disabledForDraft, true);
  assert.equal(result.details.requestCountValid, true);
  assert.equal(result.details.reporterCountValid, true);
  assert.equal(result.details.persisted, true);
});

test('回答継続の共有検査は入力欄がない場合に操作しない', async () => {
  await assert.rejects(runInNewContext('(' + inspectReporterContinuation.toString() + ')("P", "session-a", "continue")',
    { document: { querySelector: () => null } }), /unavailable/u);
});

test('復帰点の表示版と非表示版は同じ保存・取消・描画検査を使う', async () => {
  const probe = await readFile(new URL('../../src/electron/gui-smoke-session-snapshot.js', import.meta.url), 'utf8');
  for (const field of ['createdAndRendered', 'restoreConfirmationShown', 'restoreCancelPreservedConversation',
    'restoreConfirmationReopened', 'restoreDialogClosed', 'restoreStatusMatches', 'restoreEntriesMatch',
    'restoredAndRendered', 'deleteConfirmationShown', 'deletedAndRendered', 'disabledMatchesStorage', 'dialogClosed']) {
    assert.ok(probe.includes(field), field);
  }
});

test('プロジェクト名変更の検査は選択対象を確立してから保持を確認する', async () => {
  const probe = await readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8');
  const rename = probe.split('export async function inspectProjectRename')[1].split('export async function')[0];
  assert.match(rename, /selectedId = await waitFor/u);
  assert.match(rename, /selectionRetained = Boolean\(await waitFor/u);
});

test('知識ノートの全形式の表示・非表示検査を共有する', async () => {
  const [main, probe] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-project-accordion.js', import.meta.url), 'utf8'),
  ]);
  assert.ok((main.match(/inspectKnowledgeNoteRoundTrip\.toString\(\)/gu) ?? []).length >= 2);
  for (const field of ['knowledgeWorldInfoPersisted', 'knowledgeCharacterCardJsonCancelPreserved',
    'knowledgeCharacterCardJsonPersisted', 'knowledgePdfPersisted', 'knowledgeCharacterBookPersisted']) {
    assert.ok(probe.includes(field) && main.includes(field), field);
  }
});

test('コマンド許可規則の保存と不正JSON拒否は表示版・非表示版で共有する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.ok((main.match(/inspectCommandPolicy\.toString\(\)/gu) ?? []).length >= 2);
});

test('回答改訂は表示版と非表示版で同じ操作検査を使用する', async () => {
  const [main, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.ok((main.match(/inspectResponseRefinement\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(runner, /responseRefinement/u);
});

test('プロンプト編集は表示版と非表示版で同じ検査を使用する', async () => {
  const [main, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.ok((main.match(/inspectPromptComponentEditor\.toString\(\)/gu) ?? []).length >= 2);
  assert.match(runner, /promptComponentEditor/u);
});

test('モデル回答比較は表示版と非表示版で同じ操作と保存結果を検査する', async () => {
  const [main, checks, runner] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-conversation-checks.js', import.meta.url), 'utf8'),
    readFile(new URL('../run-electron-hidden-ui-smoke.js', import.meta.url), 'utf8'),
  ]);
  assert.ok((main.match(/inspectModelComparison\.toString\(\)/gu) ?? []).length >= 2);
  for (const flag of ['candidatesSaved', 'cancelPreservedState', 'snapshotSelectedAndRestored', 'originalReselected']) {
    assert.ok(checks.toLowerCase().includes(flag.toLowerCase()), flag);
    assert.ok(runner.replaceAll('?.', '.').includes('modelComparison.' + flag), flag);
  }
});

test('モデル回答比較は対象セッションを再選択して表示完了を待つ', async () => {
  const checks = await readFile(new URL('../../src/electron/gui-smoke-conversation-checks.js', import.meta.url), 'utf8');
  const comparison = checks.split('export async function inspectModelComparison')[1];
  assert.match(comparison, /dataset\.sessionId === sessionId/u);
  assert.match(comparison, /aria-pressed/u);
  assert.match(comparison, /aria-busy/u);
  assert.match(comparison, /Model comparison target is not ready/u);
});

test('ZIPインポート検査は保存内容と元セッション復帰の失敗を区別する', async () => {
  const checks = await readFile(new URL('../../src/electron/gui-smoke-conversation-import.js', import.meta.url), 'utf8');
  const zip = checks.split('export async function inspectChatGptZipImport')[1];
  assert.match(zip, /zipImportDiagnostics/u);
  assert.match(zip, /sourceFormatMatches/u);
  assert.match(zip, /messagesMatch/u);
  assert.match(zip, /originalRestored/u);
  assert.match(zip, /\.map\(\(button\) => button\.dataset\.sessionId\)/u);
  assert.doesNotMatch(zip, /filter\(\(title\) => title !==/u);
});

test('会話表示検査は依頼と回答の内容および表示領域を要求する', () => {
  const entry = (kind, text, visible = true) => ({ dataset: { entryKind: kind }, textContent: text,
    getClientRects: () => ({ length: visible ? 1 : 0 }),
    getBoundingClientRect: () => ({ left: 0, right: 100, width: 100, top: 0 }) });
  for (const [entries, request, answer] of [
    [[entry('user_query', 'question'), entry('assistant_report', 'answer')], true, true],
    [[entry('user_query', 'question'), entry('assistant_report', 'wrong')], true, false],
    [[entry('user_query', 'question', false)], false, false],
    [[entry('assistant_report', 'question'), entry('user_query', 'answer')], false, false],
  ]) {
    const result = runInNewContext('(' + inspectConversationExchange.toString() + ')("question", "answer")', {
      document: { querySelectorAll: () => entries,
        querySelector: () => ({ getBoundingClientRect: () => ({ left: 0, right: 100, width: 100 }) }) },
      getComputedStyle: () => ({}),
    });
    assert.equal(result.requestRendered, request);
    assert.equal(result.answerRendered, answer);
  }
});

test('会話表示検査は依頼と回答の左右配置と順序を確認する', () => {
  const rectangle = (left, right) => ({ left, right, width: right - left });
  const entry = (kind, text, left, right, top) => ({ dataset: { entryKind: kind }, textContent: text,
    querySelector: () => ({ textAlign: 'left' }),
    getClientRects: () => [{}], getBoundingClientRect: () => ({ ...rectangle(left, right), top }) });
  const entries = [entry('user_query', '依頼文', 60, 100, 0), entry('assistant_report', '回答文', 0, 80, 20)];
  const document = { querySelectorAll: () => entries, querySelector: () => ({ getBoundingClientRect: () => rectangle(0, 100) }) };
  const inspect = () => runInNewContext('(' + inspectConversationExchange.toString() + ')("依頼文", "回答文")',
    { document, getComputedStyle: (element) => element.textAlign ? element : ({}) });
  const result = inspect();
  for (const key of ['requestRendered', 'answerRendered', 'requestAligned', 'answerAligned', 'ordered']) assert.equal(result[key], true);
  assert.equal(result.requestTextLeftAligned, true);
  entries[0].querySelector = () => ({ textAlign: 'right' });
  assert.equal(inspect().requestTextLeftAligned, false);
  entries[0].querySelector = () => ({ textAlign: 'left' });
  entries.unshift(entry('assistant_report', '回答文', 0, 80, -20));
  assert.equal(inspect().ordered, true, '以前の同文回答を現在の依頼に対応付けない');
  entries.shift();
  entries[0] = entry('user_query', '依頼文', 0, 40, 30);
  entries[1] = entry('assistant_report', '回答文', 20, 100, 0);
  const incorrect = inspect();
  for (const key of ['requestAligned', 'answerAligned', 'ordered']) assert.equal(incorrect[key], false);
});

const successfulResult = Object.freeze({
  conversationTranslationVisible: true,
  translationRequestUsedLocalCompletion: true,
  temporaryChatVisible: true,
  sideChatVisible: true,
  temporaryChatPreservedConversation: true,
  temporaryChatContextReachedLocalModel: true,
  narrationButtonRendered: true,
  narrationVoiceCount: 1,
  narrationStarted: true,
  narrationStopped: true,
  narrationUnavailableShown: false,
});

test('可視GUI smokeは翻訳・一時チャット・サイドチャットの結果を個別に必須化する', () => {
  const checks = createGuiSmokeConversationChecks(successfulResult,
    { translationRequestObserved: true, temporaryChatContextObserved: true });
  assert.deepEqual(checks, {
    conversationTranslationVisible: true,
    translationRequestUsedLocalCompletion: true,
    temporaryChatVisible: true,
    sideChatVisible: true,
    temporaryChatPreservedConversation: true,
    temporaryChatContextReachedLocalModel: true,
    narrationPassed: true,
  });

  const translationFailed = createGuiSmokeConversationChecks({ ...successfulResult, conversationTranslationVisible: false },
    { translationRequestObserved: true, temporaryChatContextObserved: true });
  const localModelNotReached = createGuiSmokeConversationChecks(successfulResult,
    { translationRequestObserved: false, temporaryChatContextObserved: false });
  const temporaryChatCorruptedConversation = createGuiSmokeConversationChecks({
    ...successfulResult, temporaryChatPreservedConversation: false,
  }, { translationRequestObserved: true, temporaryChatContextObserved: true });
  assert.equal(translationFailed.conversationTranslationVisible, false);
  assert.equal(localModelNotReached.translationRequestUsedLocalCompletion, false);
  assert.equal(localModelNotReached.temporaryChatContextReachedLocalModel, false);
  assert.equal(temporaryChatCorruptedConversation.temporaryChatPreservedConversation, false);
});

test('音声がない環境は読み上げ開始ではなく利用不可表示を明示した場合だけ受け入れる', () => {
  const unavailable = createGuiSmokeConversationChecks({ ...successfulResult, narrationVoiceCount: 0,
    narrationStarted: false, narrationStopped: true, narrationUnavailableShown: true },
  { translationRequestObserved: true, temporaryChatContextObserved: true });
  const missingFallback = createGuiSmokeConversationChecks({ ...successfulResult, narrationVoiceCount: 0,
    narrationStarted: false, narrationStopped: true, narrationUnavailableShown: false },
  { translationRequestObserved: true, temporaryChatContextObserved: true });
  assert.equal(unavailable.narrationPassed, true);
  assert.equal(missingFallback.narrationPassed, false);
});

test('Main GUI acceptance checks include the shared conversation feature gate', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /\.\.\.createGuiSmokeConversationChecks\(conversationResult,/u,
    'Main GUI smokeが翻訳・一時チャット・読み上げ結果を必須checksへ加えてください');
  assert.match(main, /createGuiSmokeConversationChecks[\s\S]{0,220}translationRequestObserved:\s*guiSmokeTranslationRequestObserved/u);
  assert.match(main, /temporaryChatContextObserved:\s*guiSmokeTemporaryChatContextObserved/u);
});

test('許可規則の表示検査は保存結果を待ち、不正入力後も元の規則を復元する', async () => {
  const original = [{ id: 'git_status', timeout_seconds: 10 }];
  let stored = structuredClone(original);
  let notifications = 0;
  const input = { value: JSON.stringify(original), dispatchEvent() {} };
  const status = { textContent: '' };
  const timeout = { value: '10', dispatchEvent() {
    const candidate = JSON.parse(input.value);
    candidate[0].timeout_seconds = Number(this.value);
    input.value = JSON.stringify(candidate);
  } };
  const save = { disabled: false, click() {
    this.disabled = true;
    queueMicrotask(() => {
      try {
        stored = JSON.parse(input.value);
        status.textContent = '保存成功';
        this.disabled = true;
      } catch {
        status.textContent = '保存失敗';
        this.disabled = false;
      }
    });
  } };
  const elements = {
    '#command-policy-rules fieldset': { querySelectorAll: () => Array.from({ length: 4 }, () => ({
      getBoundingClientRect: () => ({ top: 10 }), getAttribute: () => '項目',
    })) },
    '.command-policy-header': { hidden: false },
    'fieldset.settings-group.ui-group': {},
    '#settings-panel': { hidden: false },
    '#settings-tab-command-policy': { click() {} },
    '#command-policy-details': { open: true },
    '#command-policy-json': input,
    '#command-policy-save': save,
    '#command-policy-status': status,
    '#command-policy-rule-0-timeout_seconds': timeout,
  };
  const waitForDom = async (predicate) => {
    notifications++;
    await Promise.resolve();
    return Boolean(predicate());
  };
  const result = await runInNewContext('(' + inspectCommandPolicy.toString() + ')(waitForDom)', {
    waitForDom, document: { querySelector: (selector) => elements[selector] },
    getComputedStyle: () => ({ borderTopLeftRadius: '12px', borderTopStyle: 'solid', borderTopWidth: '1px' }),
    window: { ataraxia: { commands: { getPolicy: async () => structuredClone(stored) } } },
    structuredClone, Event: class {}, JSON,
  });
  assert.equal(result.passed, true);
  assert.equal(notifications, 4);
  assert.deepEqual(stored, original);
});
