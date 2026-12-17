import { resolveGuiTheme } from '../domain/gui-theme.js';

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
    getDisplaySettings() { return { ...currentDisplay }; },
    async setDisplaySettings(candidate) {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
        throw new TypeError('GUI display settings are invalid.');
      }
      const next = normalizeDisplaySettings({ ...currentDisplay, ...candidate });
      const write = displayWrite.then(async () => {
        await saveDisplaySettings(next);
        currentDisplay = next;
        return { ...next };
      });
      displayWrite = write.catch(() => {});
      return write;
    },
  });
}

function normalizeDisplaySettings(value) {
  const source = value && typeof value === 'object' ? value : {};
  const scale = Object.hasOwn(source, 'fontScalePercent') ? source.fontScalePercent : 100;
  const width = Object.hasOwn(source, 'conversationWidthPercent') ? source.conversationWidthPercent : 100;
  const reduceMotion = Object.hasOwn(source, 'reduceMotion') ? source.reduceMotion : false;
  const autoScroll = Object.hasOwn(source, 'autoScroll') ? source.autoScroll : true;
  if (!Number.isInteger(scale) || scale < 80 || scale > 140 || scale % 10 !== 0
      || !Number.isInteger(width) || width < 25 || width > 100 || width % 5 !== 0
      || typeof reduceMotion !== 'boolean'
      || typeof autoScroll !== 'boolean') {
    throw new TypeError('GUI display settings are invalid.');
  }
  return { fontScalePercent: scale, conversationWidthPercent: width,
    reduceMotion, autoScroll };
}
