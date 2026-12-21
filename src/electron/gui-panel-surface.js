import { normalizeGuiPanelSurface, getGuiBackgroundOverlayPercent } from '../domain/gui-panel-surface.js';

export function applyGuiPanelSurface(document, value) {
  const surface = normalizeGuiPanelSurface(value);
  const root = document.documentElement;
  root.style.setProperty('--gui-panel-opacity', `${surface.opacityPercent}%`);
  root.style.setProperty('--gui-panel-blur', `${surface.blurPixels}px`);
  root.style.setProperty('--gui-background-overlay', `${getGuiBackgroundOverlayPercent(surface.opacityPercent)}%`);
  root.dataset.guiPanelBlur = String(!surface.blurDisabled && surface.blurPixels > 0);
}
