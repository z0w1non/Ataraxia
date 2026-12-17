export async function inspectMediaTools(smokeName, sessionId) {

  const waitFor = async (predicate, timeout = 6000) => {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) { if (predicate()) return true; await new Promise((resolve) => setTimeout(resolve, 25)); }
    return false;
  };
  const session = document.querySelector(`#project-list > li[data-project-name="${CSS.escape(smokeName)}"] [data-session-select="${CSS.escape(sessionId)}"]`);
  const selectedSessionRecord = (await window.ataraxia.sessions.list(smokeName))
    .find((entry) => entry.id === sessionId);
  const composer = document.querySelector('#conversation-request');
  const mediaTools = document.querySelector('#media-tools');
  const mediaDisclosure = document.querySelector('#media-tools-details');
  const captionButton = document.querySelector('#media-caption-run');
  let activeStableSamples = 0;
  session?.click();
  const active = await waitFor(() => {
    const ready = !composer.disabled && !mediaTools.disabled && !captionButton.disabled
      && selectedSessionRecord
      && document.querySelector('#selected-session')?.textContent === smokeName + ' / ' + selectedSessionRecord.title
      && document.querySelector(`#project-list > li[data-project-name="${CSS.escape(smokeName)}"] [data-session-select="${CSS.escape(sessionId)}"]`)
        ?.getAttribute('aria-pressed') === 'true';
    activeStableSamples = ready ? activeStableSamples + 1 : 0;
    return activeStableSamples >= 4;
  });
  if (!active) return { active: false, composerDisabled: composer.disabled,
    mediaToolsDisabled: mediaTools.disabled, captionButtonDisabled: captionButton.disabled,
    selectedSession: document.querySelector('#selected-session')?.textContent ?? '', activeStableSamples };
  if (!mediaDisclosure.open) mediaDisclosure.querySelector(':scope > summary')?.click();
  const composerBefore = composer.value;
  const conversationBefore = document.querySelector('#conversation-entries')?.textContent ?? '';
  const captionPrompt = document.querySelector('#media-caption-prompt');
  captionPrompt.value = 'Synthetic GUI caption instruction';
  captionPrompt.dispatchEvent(new Event('input', { bubbles: true }));
  captionButton.click();
  const imageShown = await waitFor(() => {
    const result = document.querySelector('#media-tool-result');
    const insert = document.querySelector('#media-tool-insert');
    const status = document.querySelector('#media-tool-status').textContent;
    return result.value === '合成画像caption' && !result.readOnly && !insert.disabled && status.includes('確認・編集');
  });
  if (!imageShown) console.log('GUI smoke media caption did not reach editable result: ' + JSON.stringify({
    selectedSessionId: document.querySelector(`#project-list > li[data-project-name="${CSS.escape(smokeName)}"] [aria-pressed="true"]`)
      ?.getAttribute('data-session-select') ?? null,
    expectedSessionId: sessionId, selectedSessionLabel: document.querySelector('#selected-session')?.textContent ?? '',
    buttonDisabled: captionButton.disabled, result: document.querySelector('#media-tool-result').value,
    resultReadOnly: document.querySelector('#media-tool-result').readOnly,
    insertDisabled: document.querySelector('#media-tool-insert').disabled,
    status: document.querySelector('#media-tool-status').textContent,
  }));
  const imageStatus = document.querySelector('#media-tool-status').textContent;
  const captionEditable = !document.querySelector('#media-tool-result').readOnly;
  const imageResult = document.querySelector('#media-tool-result');
  imageResult.value += '（smoke編集）';
  imageResult.dispatchEvent(new Event('input', { bubbles: true }));
  const imageWasNotInserted = composer.value === composerBefore;
  document.querySelector('#media-tool-insert').click();
  const imageInserted = composer.value.includes('合成画像caption（smoke編集）');
  const imageDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  const transcriptionLanguage = document.querySelector('#media-transcription-language');
  transcriptionLanguage.value = 'ja';
  transcriptionLanguage.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#media-transcription-run').click();
  const audioShown = await waitFor(() => {
    const result = document.querySelector('#media-tool-result');
    const insert = document.querySelector('#media-tool-insert');
    return result.value === '合成音声文字起こし' && !result.readOnly && !insert.disabled;
  });
  const audioWasNotInserted = composer.value === composerBefore;
  document.querySelector('#media-tool-insert').click();
  const audioInserted = composer.value.includes('合成音声文字起こし');
  const audioDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#media-microphone-start').click();
  const microphoneStarted = await waitFor(() => !document.querySelector('#media-microphone-stop').disabled);
  await new Promise((resolve) => setTimeout(resolve, 750));
  document.querySelector('#media-microphone-stop').click();
  const recordingReady = await waitFor(() => !document.querySelector('#media-microphone-transcribe').disabled);
  const microphoneNotInserted = composer.value === composerBefore;
  document.querySelector('#media-microphone-transcribe').click();
  const microphoneTranscriptShown = await waitFor(() => document.querySelector('#media-tool-status').textContent.includes('文字起こし結果を確認'));
  const microphoneTranscriptNotInserted = composer.value === composerBefore;
  document.querySelector('#media-tool-insert').click();
  const microphoneTranscriptInserted = composer.value.includes('合成音声文字起こし');
  const microphoneTranscriptDidNotSend = conversationBefore === (document.querySelector('#conversation-entries')?.textContent ?? '');
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#media-tool-discard').click();
  const mediaResultDiscarded = document.querySelector('#media-tool-result').value === ''
    && document.querySelector('#media-tool-insert').disabled;
  return { active, imageShown, imageStatus, captionEditable, imageWasNotInserted, imageInserted, imageDidNotSend,
    audioShown, audioWasNotInserted, audioInserted, audioDidNotSend, microphoneStarted, recordingReady,
    microphoneNotInserted, microphoneTranscriptShown, microphoneTranscriptNotInserted,
    microphoneTranscriptInserted, microphoneTranscriptDidNotSend, mediaResultDiscarded };
    
}
