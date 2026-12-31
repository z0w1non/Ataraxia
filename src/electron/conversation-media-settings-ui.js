import { readOtherConversationMediaSettings } from './conversation-other-media-settings-ui.js';

// 送信時の専用画面の値を依頼単位で固定する。
export function readConversationMediaSettings(document, { readWanA14b = () => undefined } = {}) {
  const fields = { image: { modelId: 'generated-image-model', width: 'generated-image-width', height: 'generated-image-height',
    steps: 'generated-image-steps', cfg: 'generated-image-cfg', seed: 'generated-image-seed', negative: 'generated-image-negative' },
  video: { modelId: 'video-generation-model', width: 'video-generation-width', height: 'video-generation-height',
    frames: 'video-generation-frames', steps: 'video-generation-steps', cfg: 'video-generation-cfg', seed: 'video-generation-seed',
    negative: 'video-generation-negative' } };
  const result = readOtherConversationMediaSettings(document);
  for (const [kind, entries] of Object.entries(fields)) {
    const settings = {};
    for (const [key, id] of Object.entries(entries)) {
      const field = document.getElementById(id);
      if (!field || field.disabled) continue;
      if (key === 'modelId') {
        if (field.value) settings[key] = field.value;
        else if (kind === 'video') settings[key] = null;
      } else if (key === 'negative') settings[key] = field.value;
      else if (field.value !== '' && field.validity.valid) settings[key] = Number(field.value);
    }
    result[kind] = settings;
  }
  if (result.video.modelId === 'wan22-a14b') {
    const assets = readWanA14b();
    if (assets) result.video.wanA14b = assets;
  }
  return result;
}
