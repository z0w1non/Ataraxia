export function isNarrationSmokeAccepted(result) {
  const voiceCount = result?.narrationVoiceCount;
  return result?.narrationButtonRendered === true
    && (Number.isSafeInteger(voiceCount) && voiceCount > 0
      ? result.narrationStarted === true && result.narrationStopped === true
      : voiceCount === 0 && result.narrationUnavailableShown === true
        && result.narrationStarted === false && result.narrationStopped === true);
}

export function createGuiSmokeConversationChecks(result, {
  translationRequestObserved = false,
  temporaryChatContextObserved = false,
} = {}) {

  return {
    conversationTranslationVisible: result?.conversationTranslationVisible === true,
    translationRequestUsedLocalCompletion: result?.translationRequestUsedLocalCompletion === true
      && translationRequestObserved === true,
    temporaryChatVisible: result?.temporaryChatVisible === true,
    sideChatVisible: result?.sideChatVisible === true,
    temporaryChatPreservedConversation: result?.temporaryChatPreservedConversation === true,
    temporaryChatContextReachedLocalModel: result?.temporaryChatContextReachedLocalModel === true
      && temporaryChatContextObserved === true,
    narrationPassed: isNarrationSmokeAccepted(result),
  };
}
