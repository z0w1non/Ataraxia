export const settingsSubpages = Object.freeze({
  'model-connection': [
    ['connection', '接続方式'], ['models', 'モデル管理'], ['runtime', 'KoboldCpp実行環境'],
    ['media', '媒体生成環境'], ['profiles', '接続プロファイル'],
  ],
  generation: [
    ['parameters', '生成パラメータ'], ['presets', 'プリセット'], ['scope', '適用範囲別設定'],
    ['diagnostics', '診断'], ['workflow', '作業手順・コンテキスト'],
  ],
});

export function resolveSettingsSubpage(page, requested, previous) {
  const items = settingsSubpages[page];
  if (!items) return null;
  return [requested, previous].find(value => items.some(([id]) => id === value)) ?? items[0][0];
}
