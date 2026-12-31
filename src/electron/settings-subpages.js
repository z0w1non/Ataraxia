export const settingsSubpages = Object.freeze({
  'model-management': [['models', '言語'], ['image-models', '画像'], ['video-models', '動画'], ['audio-models', '音声'], ['shared-models', '共通モデル']],
  'model-connection': [
    ['connection', '接続'], ['runtime', '実行環境'],
  ],
  'media-generation': [
    ['environment', '共通設定'], ['image', '画像'],
    ['video', '動画'], ['audio', '音声'], ['library', 'メディア管理'],
    ['automation', '自動生成'],
  ],
  generation: [
    ['parameters', '生成パラメータ'], ['presets', 'プリセット'], ['scope', '適用範囲別設定'],
    ['diagnostics', '診断'], ['workflow', '作業手順・コンテキスト'],
  ],
});

export function resolveSettingsSubpage(page, requested, previous) {
  const items = settingsSubpages[page];
  if (!items) return null;
  if (page === 'model-connection' && requested === 'profiles') requested = 'connection';
  return [requested, previous].find(value => items.some(([id]) => id === value)) ?? items[0][0];
}
