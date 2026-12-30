// 非表示 GUI 検証専用の短い無音 PCM。
export function createSyntheticSpeechWave({ audible = false } = {}) {
  if (audible) {
    const bytes = new Uint8Array(44 + 2400 * 2);
    bytes.set(createSyntheticSpeechWave().subarray(0, 44));
    const view = new DataView(bytes.buffer);
    view.setUint32(4, bytes.length - 8, true); view.setUint32(40, bytes.length - 44, true);
    for (let i = 0; i < 2400; i++) view.setInt16(44 + i * 2, Math.round(4000 * Math.sin(i * 2 * Math.PI * 440 / 24000)), true);
    return bytes;
  }
  const bytes = new Uint8Array(46), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, 38, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, 2, true); return bytes;
}

export function createSyntheticStereoWave() {
  const bytes = new Uint8Array(48); bytes.set(createSyntheticSpeechWave().subarray(0, 44));
  const view = new DataView(bytes.buffer);
  view.setUint32(4, 40, true); view.setUint16(22, 2, true); view.setUint32(28, 96000, true);
  view.setUint16(32, 4, true); view.setUint32(40, 4, true);
  view.setInt16(44, 1000, true); view.setInt16(46, 500, true);
  return bytes;
}

export async function inspectSpeechGeneration() {
  const find = selector => document.querySelector(selector);
  const wait = async predicate => {
    const end = Date.now() + 5000;
    while (Date.now() < end) { if (predicate()) return true; await new Promise(resolve => setTimeout(resolve, 25)); }
    return false;
  };
  const panel = find('#settings-panel'), wasOpen = !panel.hidden;
  const page = find('[data-settings-page][aria-selected="true"]')?.dataset.settingsPage;
  const subpage = find('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  if (!wasOpen) find('#settings-view-toggle').click();
  try {
    find('#settings-tab-media-generation').click();
    find('[data-settings-subpage-button="audio"]')?.click();
    const visible = await wait(() => find('#speech-generation-form').checkVisibility());
    if (!visible) return false;
    find('#speech-generation-refresh').click();
    const speakersLoaded = await wait(() => find('#speech-generation-speakers option')?.value === '1');
    const rows = find('#speech-generation-rows'), initial = rows.children.length;
    const backend = find('#speech-backend'), pitch = rows.firstElementChild.querySelector('[data-speech-field="pitch"]');
    backend.value = 'windows'; backend.dispatchEvent(new Event('change', { bubbles: true }));
    const windowsSelected = await wait(() => pitch.disabled && !backend.disabled && find('#speech-generation-speakers option'));
    const language = find('#speech-language');
    language.value = 'ja-JP'; language.dispatchEvent(new Event('change', { bubbles: true }));
    const languageFiltered = find('#speech-generation-speakers').children.length === 1
      && find('#speech-generation-speakers option')?.value === '2';
    backend.value = 'voicevox'; backend.dispatchEvent(new Event('change', { bubbles: true }));
    const voicevoxRestored = await wait(() => !pitch.disabled && !backend.disabled && find('#speech-generation-speakers option'));
    find('#speech-generation-add').click();
    const added = rows.children.length === initial + 1;
    rows.lastElementChild.querySelector('[data-speech-remove]').click();
    const removed = rows.children.length === initial;
    const text = rows.firstElementChild.querySelector('[data-speech-field="text"]');
    const target = rows.firstElementChild.querySelector('[data-speech-field="target"]');
    const originalText = text.value;
    text.value = 'Synthetic baseline';
    const draft = find('#speech-draft-text'), narrator = find('#speech-draft-narration'), dialogue = find('#speech-draft-dialogue');
    const draftValues = [draft.value, narrator.value, dialogue.value];
    draft.value = '地の文。「会話。」'; narrator.value = '2'; dialogue.value = '3';
    find('#speech-draft-apply').click();
    const assigned = rows.children.length === initial + 2
      && rows.children[initial].querySelector('[data-speech-field="speaker"]').value === '2'
      && rows.children[initial + 1].querySelector('[data-speech-field="speaker"]').value === '3'
      && rows.children[initial + 1].querySelector('[data-speech-field="text"]').value === '会話。';
    while (rows.children.length > initial) rows.lastElementChild.querySelector('[data-speech-remove]').click();
    draft.value = '「未閉鎖'; find('#speech-draft-apply').click();
    const invalidDraft = rows.children.length === initial && draft.value === '「未閉鎖';
    [draft.value, narrator.value, dialogue.value] = draftValues;
    text.value = originalText;
    target.value = '2';
    const previous = text.value; text.value = 'Synthetic speech. '.repeat(130);
    const normalize = find('[data-speech-processing="normalize"]');
    const previousNormalize = normalize.checked; normalize.checked = true;
    find('#speech-generation-submit').click();
    const saved = await wait(() => find('#speech-generation-status').textContent.includes('synthetic.wav'));
    text.value = 'Synthetic quality';
    find('#speech-quality').click();
    const quality = await wait(() => find('#speech-generation-status').textContent.includes('synthetic.wav')
      && find('#speech-generation-status').textContent.includes('相違は 0'));
    target.value = ''; text.value = previous; normalize.checked = previousNormalize; find('#speech-generation-status').textContent = '';
    return speakersLoaded && windowsSelected && languageFiltered && voicevoxRestored && added && removed && assigned && invalidDraft && saved && quality;
  } finally {
    if (!wasOpen) find('#settings-close').click();
    else {
      if (page) find(`[data-settings-page="${page}"]`)?.click();
      if (subpage) find(`[data-settings-subpage-button="${subpage}"]`)?.click();
    }
  }
}

export async function inspectAudioMixing() {
  const find = selector => document.querySelector(selector);
  const wait = async predicate => {
    const end = Date.now() + 5000;
    while (Date.now() < end) { if (predicate()) return true; await new Promise(resolve => setTimeout(resolve, 25)); }
    return false;
  };
  const panel = find('#settings-panel'), wasOpen = !panel.hidden;
  const page = find('[data-settings-page][aria-selected="true"]')?.dataset.settingsPage;
  const subpage = find('[data-settings-subpage-button][aria-current="page"]')?.dataset.settingsSubpageButton;
  if (!wasOpen) find('#settings-view-toggle').click();
  try {
    find('#settings-tab-media-generation').click();
    find('[data-settings-subpage-button="audio"]')?.click();
    if (!await wait(() => find('#audio-mix-form').checkVisibility())) return false;
    find('#audio-mix-select').click();
    const selected = await wait(() => find('#audio-mix-rows').children.length === 2);
    if (!selected) return false;
    find('#audio-mix-rows [data-mix-field="offsetMs"]').value = '20';
    find('#audio-mix-normalize').checked = true;
    find('#audio-mix-submit').click();
    const mixed = await wait(() => find('#audio-mix-status').textContent.includes('synthetic-mix.wav'));
    find('#audio-mix-rows [data-stem="center"]').click();
    const separated = await wait(() => find('#audio-mix-status').textContent.includes('synthetic-mix.wav'));
    find('#audio-mix-rows [data-stem="harmonic"]').click();
    const spectral = await wait(() => find('#audio-mix-status').textContent.includes('synthetic-mix.wav'));
    const reference = find('#audio-mix-reference');
    reference.selectedIndex = 1; reference.dispatchEvent(new Event('change', { bubbles: true }));
    const guidedButton = find('#audio-mix-rows').children[1].querySelector('[data-reference-target]');
    find('#audio-mix-status').textContent = '';
    guidedButton.click();
    const guided = await wait(() => find('#audio-mix-status').textContent.includes('synthetic-mix.wav'));
    find('#sound-effect-loop').checked = true;
    find('#sound-effect-submit').click();
    const generated = await wait(() => find('#sound-effect-status').dataset.result === 'saved');
    const outputObserved = find('#sound-effect-status').textContent.includes('24000')
      && (find('#sound-effect-status').textContent.match(/\d+\.\d{2}%/gu)?.length ?? 0) >= 2;
    find('#sound-effect-loop').checked = false;
    find('#audio-gallery-import').click();
    const imported = await wait(() => find('#audio-gallery-list').options.length > 0);
    if (!imported) return false;
    find('#audio-gallery-favorite').click();
    const favorited = await wait(() => find('#audio-gallery-favorite').getAttribute('aria-pressed') === 'true');
    const audioId = find('#audio-gallery-list').value;
    find('#media-gallery-load').click();
    const unified = await wait(() => [...find('#media-gallery-list').options].some(option => option.value === 'audio:' + audioId));
    if (!unified) return false;
    find('#media-gallery-list').value = 'audio:' + audioId;
    find('#media-gallery-list').dispatchEvent(new Event('change'));
    const exportFormat = find('#media-export-format');
    const exportSummary = exportFormat.closest('details').querySelector('summary');
    exportSummary.click();
    exportFormat.value = 'mp3'; exportFormat.dispatchEvent(new Event('change', { bubbles: true }));
    const exportSettings = !find('#media-export-run').disabled && !find('#media-export-bitrate-row').hidden
      && find('#media-export-depth-row').hidden && [...exportFormat.options].some(option => option.value === 'flac');
    exportFormat.value = 'wav'; exportFormat.dispatchEvent(new Event('change', { bubbles: true }));
    exportSummary.click();
    const waveform = await wait(() => !find('#media-gallery-waveform').hidden);
    find('#media-gallery-play-audio').click();
    const unifiedPreview = await wait(() => !find('#media-gallery-audio-preview').hidden
      && find('#media-gallery-audio-preview').getAttribute('src')?.startsWith('data:audio/wav'));
    find('#media-gallery-open').click();
    const opened = await wait(() => find('#audio-gallery-list').value === audioId && !find('#audio-gallery-list').disabled);
    find('#audio-gallery-play').click();
    const previewed = await wait(() => find('#audio-gallery-preview').getAttribute('src')?.startsWith('data:audio/wav'));
    find('#audio-gallery-mix').click();
    const added = await wait(() => find('#audio-mix-rows').children.length === 3);
    const interference = find('#audio-mix-interference');
    const currentGuidedButton = find('#audio-mix-rows').children[1].querySelector('[data-reference-target]');
    interference.selectedIndex = 1; interference.dispatchEvent(new Event('change', { bubbles: true }));
    const duplicateReferenceBlocked = currentGuidedButton.disabled;
    interference.selectedIndex = 3; interference.dispatchEvent(new Event('change', { bubbles: true }));
    const competingReferenceAvailable = !currentGuidedButton.disabled;
    interference.selectedIndex = 0; interference.dispatchEvent(new Event('change', { bubbles: true }));
    find('#audio-gallery-revoke').click();
    const revoked = await wait(() => find('#audio-gallery-list').options.length === 0);
    const invalidated = await wait(() => find('#media-gallery-list').options.length === 0);
    return mixed && separated && spectral && guided && generated && outputObserved && favorited && unified && exportSettings && waveform && unifiedPreview && opened && previewed && added
      && duplicateReferenceBlocked && competingReferenceAvailable && revoked && invalidated
      && find('#media-gallery-waveform').hidden && find('#media-gallery-audio-preview').hidden;
  } finally {
    find('#audio-mix-normalize').checked = false;
    if (!wasOpen) find('#settings-close').click();
    else {
      if (page) find(`[data-settings-page="${page}"]`)?.click();
      if (subpage) find(`[data-settings-subpage-button="${subpage}"]`)?.click();
    }
  }
}
