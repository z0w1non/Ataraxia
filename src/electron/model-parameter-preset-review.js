// 確認中に共有設定や選択したプリセットが変わった場合は適用しない。
export function isModelPresetReviewCurrent(expected, { settings, catalog, selectedId } = {}) {
  const selected = catalog?.presets?.find((preset) => preset.id === selectedId);
  const parameters = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  return Boolean(expected && typeof expected.activePresetId === 'string' && typeof expected.selectedId === 'string'
    && selectedId === expected.selectedId && catalog?.active_preset_id === expected.activePresetId && selected
    && parameters(expected.requestParameters) && parameters(expected.selectedParameters)
    && JSON.stringify(settings?.request_parameters) === JSON.stringify(expected.requestParameters)
    && JSON.stringify(selected.request_parameters) === JSON.stringify(expected.selectedParameters));
}
