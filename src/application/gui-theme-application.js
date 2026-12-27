import { resolveGuiTheme } from '../domain/gui-theme.js';
import { normalizeGuiPanelSurface } from '../domain/gui-panel-surface.js';

export function createGuiThemeApplication({ catalog, selection = 'system', isSystemDark, saveSelection, applyNativeThemeSelection = () => {}, onSelectionSaveFailed = () => {},
  displaySettings = {}, saveDisplaySettings } = {}) {
  if (typeof isSystemDark !== 'function' || typeof saveSelection !== 'function') {
    throw new TypeError('GUI theme application requires system-theme and persistence ports.');
  }
  let currentSelection = selection;
  let currentDisplay = normalizeDisplaySettings(displaySettings);
  let displayWrite = Promise.resolve();
  if (typeof saveDisplaySettings !== 'function') throw new TypeError('GUI display settings require a persistence port.');
  resolveGuiTheme(catalog, currentSelection, Boolean(isSystemDark()));
  applyNativeThemeSelection(currentSelection);
  return Object.freeze({
    synchronizeConfiguration(gui) {
      const selection = gui.theme ?? 'system';
      resolveGuiTheme(catalog, selection, Boolean(isSystemDark()));
      const display = normalizeDisplaySettings({
        density: gui.density ?? 'standard',
        fontFamily: gui.font_family ?? 'accessible',
        fontScalePercent: gui.font_scale ?? 100, conversationWidthPercent: gui.conversation_width ?? 100,
        roleplayIconSize: gui.roleplay_icon_size ?? 32, reduceMotion: gui.reduce_motion ?? false, autoScroll: gui.auto_scroll ?? true,
        panelSurface: { opacityPercent: gui.panel_opacity ?? 80, blurPixels: gui.panel_blur ?? 0, blurDisabled: gui.panel_blur_disabled ?? false },
      });
      if (selection !== currentSelection) applyNativeThemeSelection(selection);
      currentSelection = selection;
      currentDisplay = display;
    },
    getTheme() {
      return resolveGuiTheme(catalog, currentSelection, Boolean(isSystemDark()));
    },
    async setTheme(candidate) {
      const resolved = resolveGuiTheme(catalog, candidate, Boolean(isSystemDark()));
      try { await saveSelection(candidate); }
      catch (error) {
        try { onSelectionSaveFailed(error); } catch { /* Preserve the persistence failure. */ }
        throw error;
      }
      applyNativeThemeSelection(candidate);
      currentSelection = candidate;
      return resolved;
    },
    getDisplaySettings() { return structuredClone(currentDisplay); },
    async setDisplaySettings(candidate) {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new TypeError('GUI display settings are invalid.');
      }
      const change = structuredClone(candidate);
      const write = displayWrite.then(async () => {
        const surface = change.panelSurface;
        const next = normalizeDisplaySettings({ ...currentDisplay, ...change,
          panelSurface: surface && typeof surface === 'object' && !Array.isArray(surface)
            ? { ...currentDisplay.panelSurface, ...surface } : Object.hasOwn(change, 'panelSurface') ? surface : currentDisplay.panelSurface });
        await saveDisplaySettings(structuredClone(next));
        currentDisplay = next;
        return structuredClone(next);
      });
      displayWrite = write.catch(() => {});
      return write;
    },
  });
}

function normalizeDisplaySettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  const density = Object.hasOwn(source, 'density') ? source.density : 'standard';
  const fontFamily = Object.hasOwn(source, 'fontFamily') ? source.fontFamily : 'accessible';
  const scale = Object.hasOwn(source, 'fontScalePercent') ? source.fontScalePercent : 100;
  const width = Object.hasOwn(source, 'conversationWidthPercent') ? source.conversationWidthPercent : 100;
  const roleplayIconSize = Object.hasOwn(source, 'roleplayIconSize') ? source.roleplayIconSize : 32;
  const reduceMotion = Object.hasOwn(source, 'reduceMotion') ? source.reduceMotion : false;
  const autoScroll = Object.hasOwn(source, 'autoScroll') ? source.autoScroll : true;
  if (!['compact', 'standard', 'comfortable'].includes(density) || !['accessible', 'system'].includes(fontFamily)
      || !Number.isInteger(scale) || scale < 80 || scale > 140 || scale % 10 !== 0
      || !Number.isInteger(width) || width < 25 || width > 100 || width % 5 !== 0
      || !Number.isInteger(roleplayIconSize) || roleplayIconSize < 24 || roleplayIconSize > 128 || roleplayIconSize % 8 !== 0
      || typeof reduceMotion !== 'boolean'
      || typeof autoScroll !== 'boolean') {
    throw new TypeError('GUI display settings are invalid.');
  }
  return { density, fontFamily, fontScalePercent: scale, conversationWidthPercent: width, roleplayIconSize,
    reduceMotion, autoScroll, panelSurface: normalizeGuiPanelSurface(source.panelSurface) };
}
