export function normalizeGuiPanelSurface(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('GUI panel surface is invalid.');
  const { opacityPercent = 80, blurPixels = 0, blurDisabled = false } = value;
  if (!Number.isSafeInteger(opacityPercent) || opacityPercent < 0 || opacityPercent > 100
    || !Number.isSafeInteger(blurPixels) || blurPixels < 0 || blurPixels > 30 || typeof blurDisabled !== 'boolean') {
    throw new TypeError('GUI panel surface is invalid.');
  }
  return { opacityPercent, blurPixels, blurDisabled };
}

// 透過率が高い場合は画像の明暗に左右されないよう背景の既存の色面を強める。
export function getGuiBackgroundOverlayPercent(opacityPercent) {
  const { opacityPercent: opacity } = normalizeGuiPanelSurface({ opacityPercent });
  return 65 + Math.max(0, 80 - opacity) * 25 / 80;
}
