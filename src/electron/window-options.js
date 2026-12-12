export function createMainWindowOptions(preloadPath, { guiSmoke = false } = {}) {
  return {
    width: 1280,
    height: 850,
    minWidth: 900,
    minHeight: 600,
    show: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      ...(guiSmoke ? { additionalArguments: ['--ataraxia-gui-smoke'], backgroundThrottling: false } : {}),
    },
  };
}
