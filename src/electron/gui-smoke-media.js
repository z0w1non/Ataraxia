import { resolveUiTranslationKeys } from './ui-localization.js';

export function createGuiSmokeMediaStatusTranslations(locale, translations) {
  const keys = ['{0} の結果を確認・編集してから挿入できます。会話には送信していません。',
    '文字起こし結果を確認・編集してから依頼へ挿入できます。会話には送信していません。'];
  const [result, transcript] = locale === 'ja' ? keys : resolveUiTranslationKeys(translations, keys);
  return { result, transcript };
}

export async function inspectMediaTools(smokeName, sessionId, mediaStatusTranslations) {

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
  const mediaDialog = document.querySelector('#media-tools-dialog');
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
  document.querySelector('#media-tools-open').click();
  if (!mediaDialog?.open) throw new Error('Media dialog is closed.');
  const conversationContent = () => {
    const entries = document.querySelector('#conversation-entries')?.cloneNode(true);
    entries?.querySelectorAll('.conversation-entry-times').forEach((time) => time.remove());
    return entries?.textContent ?? '';
  };
  const composerBefore = composer.value;
  const conversationBefore = conversationContent();
  const captionPrompt = document.querySelector('#media-caption-prompt');
  captionPrompt.value = 'Synthetic GUI caption instruction';
  captionPrompt.dispatchEvent(new Event('input', { bubbles: true }));
  captionButton.click();
  const imageShown = await waitFor(() => {
    const result = document.querySelector('#media-tool-result');
    const insert = document.querySelector('#media-tool-insert');
    const status = document.querySelector('#media-tool-status').textContent;
    const [prefix, suffix] = mediaStatusTranslations.result.split('{0}');
    return result.value === '合成画像caption' && !result.readOnly && !insert.disabled
      && status.startsWith(prefix) && status.endsWith(suffix) && status.length > prefix.length + suffix.length;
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
  const imageDidNotSend = conversationBefore === conversationContent();
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  const transcriptionLanguage = document.querySelector('#media-transcription-language');
  const transcriptionSearch = document.querySelector('#media-transcription-language-search');
  const japanese = [...transcriptionLanguage.options].find((option) => option.value === 'ja');
  if (!transcriptionSearch || !japanese) throw new Error('Language search is unavailable.');
  transcriptionSearch.value = japanese.textContent.trim().slice(0, 1);
  transcriptionSearch.dispatchEvent(new Event('input', { bubbles: true }));
  const languageList = document.querySelector(`#${CSS.escape(transcriptionSearch.getAttribute('aria-controls'))}`);
  const japaneseChoice = [...(languageList?.querySelectorAll('[role="option"]') ?? [])]
    .find((option) => option.dataset.languageValue === 'ja' || option.textContent.trim() === japanese.textContent.trim());
  if (languageList?.hidden || !japaneseChoice || transcriptionSearch.getAttribute('aria-expanded') !== 'true') {
    throw new Error('Language search did not expose the expected choice.');
  }
  japaneseChoice.click();
  const languageSelectionVerified = transcriptionLanguage.value === 'ja'
    && transcriptionSearch.value === japanese.textContent.trim() && languageList.hidden;
  if (!languageSelectionVerified) throw new Error('Language selection did not reach the media control.');
  if (window.__ataraxiaGuiSmokeMarkInspected) {
    window.__ataraxiaGuiSmokeMarkInspected(transcriptionSearch, 'media-transcription-language-selection', languageSelectionVerified);
  }
  document.querySelector('#media-transcription-run').click();
  const audioShown = await waitFor(() => {
    const result = document.querySelector('#media-tool-result');
    const insert = document.querySelector('#media-tool-insert');
    return result.value === '合成音声文字起こし' && !result.readOnly && !insert.disabled;
  });
  const audioWasNotInserted = composer.value === composerBefore;
  document.querySelector('#media-tool-insert').click();
  const audioInserted = composer.value.includes('合成音声文字起こし');
  const audioDidNotSend = conversationBefore === conversationContent();
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#media-microphone-start').click();
  const microphoneStarted = await waitFor(() => !document.querySelector('#media-microphone-stop').disabled);
  const microphoneSamplesReady = microphoneStarted
    && await waitFor(() => document.querySelector('#media-microphone-stop').dataset.audioReady === 'true');
  if (!microphoneSamplesReady) {
    const stop = document.querySelector('#media-microphone-stop');
    if (!stop.disabled) stop.click();
    throw new Error('Microphone capture did not produce audio samples.');
  }
  document.querySelector('#media-microphone-stop').click();
  const recordingReady = await waitFor(() => !document.querySelector('#media-microphone-transcribe').disabled);
  const microphoneNotInserted = composer.value === composerBefore;
  document.querySelector('#media-microphone-transcribe').click();
  const microphoneTranscriptShown = await waitFor(() => {
    const status = document.querySelector('#media-tool-status').textContent;
    return status === mediaStatusTranslations.transcript;
  });
  const microphoneTranscriptNotInserted = composer.value === composerBefore;
  document.querySelector('#media-tool-insert').click();
  const microphoneTranscriptInserted = composer.value.includes('合成音声文字起こし');
  const microphoneTranscriptDidNotSend = conversationBefore === conversationContent();
  composer.value = composerBefore; composer.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('#media-tool-discard').click();
  const mediaResultDiscarded = document.querySelector('#media-tool-result').value === ''
    && document.querySelector('#media-tool-insert').disabled;
  document.querySelector('#media-tools-close').click();
  const storyboardFields = ['storyboard', 'manuscript', 'manuscript-seconds', 'manuscript-backend', 'manuscript-speaker']
    .map(name => document.querySelector('#media-composition-' + name));
  const savedStoryboardValues = storyboardFields.map(field => field.value);
  try {
    const [storyboard, manuscript, seconds, backend, speaker] = storyboardFields;
    storyboard.value = '{"width":640,"height":360,"scenes":[]}';
    manuscript.value = 'Synthetic narration.'; seconds.value = '5'; backend.value = 'windows'; speaker.value = '123';
    backend.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('#media-composition-draft').click();
    const narration = JSON.parse(storyboard.value).scenes[0]?.narration;
    if (narration?.backend !== 'windows' || narration.speaker !== 123) throw new Error('Storyboard speech backend was not retained.');
  } finally { storyboardFields.forEach((field, index) => { field.value = savedStoryboardValues[index]; }); }
  return { active, imageShown, imageStatus, captionEditable, imageWasNotInserted, imageInserted, imageDidNotSend,
    audioShown, audioWasNotInserted, audioInserted, audioDidNotSend, microphoneStarted, recordingReady,
    microphoneNotInserted, microphoneTranscriptShown, microphoneTranscriptNotInserted,
    microphoneTranscriptInserted, microphoneTranscriptDidNotSend, mediaResultDiscarded };
    
}
