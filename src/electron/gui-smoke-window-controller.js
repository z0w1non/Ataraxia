import { createGuiSmokeFocusAudit } from './gui-smoke-focus-audit.js';

export function createGuiSmokeWindowController(window, enabled, {
  schedule = setTimeout,
  cancel = clearTimeout,
  inputVisibilityMs = 180_000,
} = {}) {
  if (enabled && process.env.ATARAXIA_GUI_WAIT_TRACE === '1' && process.env.ATARAXIA_SMOKE_CHATGPT_ZIP) {
    const audit = createGuiSmokeFocusAudit(window);
    window.once('closed', () => audit.dispose());
  }
  let minimizeTimer;
  const cancelScheduledMinimize = () => {
    if (minimizeTimer === undefined) return;
    cancel(minimizeTimer);
    minimizeTimer = undefined;
  };
  return {
    minimizeDuringAutomation() {
      cancelScheduledMinimize();
      if (!enabled || window.isDestroyed() || window.isMinimized()) return;
      window.minimize();
    },
    prepareForDisplay() {
      if (!enabled || window.isDestroyed()) return;
      cancelScheduledMinimize();
      if (window.isMinimized()) window.restore();
    },
    prepareForInput({ minimizeAfterMs = inputVisibilityMs } = {}) {
      if (!enabled || window.isDestroyed()) return;
      this.prepareForDisplay();
      window.show?.();
      window.focus();
      minimizeTimer = schedule(() => {
        minimizeTimer = undefined;
        if (!window.isDestroyed() && !window.isMinimized()) window.minimize();
      }, minimizeAfterMs);
      minimizeTimer?.unref?.();
    },
  };
}
