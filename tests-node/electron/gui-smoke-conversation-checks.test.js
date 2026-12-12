import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createGuiSmokeConversationChecks } from '../../src/electron/gui-smoke-conversation-checks.js';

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
