import { resolveGuiTheme } from '../domain/gui-theme.js';

export function createGuiThemeApplication({ catalog, selection = 'system', isSystemDark, saveSelection, applyNativeThemeSelection = () => {},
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
      await saveSelection(candidate);
      applyNativeThemeSelection(candidate);
      currentSelection = candidate;
      return resolved;
    },
    getDisplaySettings() { return { ...currentDisplay }; },
    async setDisplaySettings(candidate) {
      const next = normalizeDisplaySettings(candidate);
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
  const scale = source.fontScalePercent ?? 100;
  const width = source.conversationWidthPercent ?? 100;
  if (!Number.isInteger(scale) || scale < 80 || scale > 140 || scale % 10 !== 0
      || !Number.isInteger(width) || width < 25 || width > 100 || width % 5 !== 0
      || typeof (source.reduceMotion ?? false) !== 'boolean'
      || typeof (source.autoScroll ?? true) !== 'boolean') {
    throw new TypeError('GUI display settings are invalid.');
  }
  return { fontScalePercent: scale, conversationWidthPercent: width,
    reduceMotion: source.reduceMotion ?? false, autoScroll: source.autoScroll ?? true };
}
