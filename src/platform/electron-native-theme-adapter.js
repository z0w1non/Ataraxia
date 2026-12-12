const themeSelections = new Set(['system', 'light', 'dark']);

export function createElectronNativeThemeAdapter(nativeTheme, { isSystemDark = () => nativeTheme?.shouldUseDarkColors } = {}) {
  if (!nativeTheme || typeof nativeTheme.on !== 'function' || typeof nativeTheme.removeListener !== 'function'
      || typeof nativeTheme.shouldUseDarkColors !== 'boolean' || !themeSelections.has(nativeTheme.themeSource)
      || typeof isSystemDark !== 'function') {
    throw new TypeError('Electron NativeTheme adapter requires the Electron NativeTheme port.');
  }

  return Object.freeze({
    isSystemDark: () => Boolean(isSystemDark()),
    applySelection(selection) {
      if (!themeSelections.has(selection)) throw new TypeError('Electron NativeTheme selection is invalid.');
      nativeTheme.themeSource = selection;
    },
    subscribeUpdated(listener) {
      if (typeof listener !== 'function') throw new TypeError('Electron NativeTheme update listener is required.');
      let subscribed = true;
      const onUpdated = () => { if (subscribed) listener(); };
      nativeTheme.on('updated', onUpdated);
      return () => {
        if (!subscribed) return;
        subscribed = false;
        nativeTheme.removeListener('updated', onUpdated);
      };
    },
  });
}
