import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { createGuiSmokeConversationChecks, inspectConversationExchange } from '../../src/electron/gui-smoke-conversation-checks.js';

test('復帰点の表示版と非表示版は同じ保存・取消・描画検査を使う', async () => {
  const [main, probe] = await Promise.all([
    readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8'),
    readFile(new URL('../../src/electron/gui-smoke-session-snapshot.js', import.meta.url), 'utf8'),
  ]);
  assert.ok((main.match(/inspectSessionSnapshotRoundTrip\.toString\(\)/gu) ?? []).length >= 2);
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
    getClientRects: () => [{}], getBoundingClientRect: () => ({ ...rectangle(left, right), top }) });
  const entries = [entry('user_query', '依頼文', 60, 100, 0), entry('assistant_report', '回答文', 0, 80, 20)];
  const document = { querySelectorAll: () => entries, querySelector: () => ({ getBoundingClientRect: () => rectangle(0, 100) }) };
  const inspect = () => runInNewContext('(' + inspectConversationExchange.toString() + ')("依頼文", "回答文")',
    { document, getComputedStyle: () => ({}) });
  const result = inspect();
  for (const key of ['requestRendered', 'answerRendered', 'requestAligned', 'answerAligned', 'ordered']) assert.equal(result[key], true);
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
