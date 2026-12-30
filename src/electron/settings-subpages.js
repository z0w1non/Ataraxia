export const settingsSubpages = Object.freeze({
  'model-connection': [
    ['connection', '接続'], ['models', 'モデル管理'], ['runtime', '実行環境'],
  ],
  'media-generation': [
    ['environment', '実行環境'], ['media-models', 'モデル管理'], ['image', '画像生成'],
    ['video', '動画生成・編集'], ['audio', '音声生成・編集'], ['library', 'メディア管理'],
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
