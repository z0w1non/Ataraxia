import { MIN_WINDOW_WIDTH, MIN_WINDOW_HEIGHT } from './window-state.js';

export function resolveGuiSmokePresentation(argv = []) {
  if (!Array.isArray(argv) || !argv.includes('--ataraxia-gui-smoke')) return 'normal';
  return argv.includes('--ataraxia-hidden-ui-smoke') ? 'hidden-smoke' : 'visible-smoke';
}

export function createMainWindowOptions(preloadPath, { guiSmoke = false, hiddenSmoke = false, bounds,
  minWidth = MIN_WINDOW_WIDTH, minHeight = MIN_WINDOW_HEIGHT } = {}) {
  const windowBounds = bounds ?? { width: 1280, height: 850 };
  return {
    ...(Number.isFinite(windowBounds.x) ? { x: windowBounds.x } : {}),
    ...(Number.isFinite(windowBounds.y) ? { y: windowBounds.y } : {}),
    width: windowBounds.width,
    height: windowBounds.height,
    minWidth,
    minHeight,
    show: false,
    ...(guiSmoke && hiddenSmoke ? { focusable: false } : {}),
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

