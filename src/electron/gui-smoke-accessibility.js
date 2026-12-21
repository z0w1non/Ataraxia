import { summarizeAccessibilityTree, summarizeNavigationLandmarks } from './accessibility-tree-audit.js';
import { assessGuiDialogAccessibilityAudit } from './gui-smoke-dialog-accessibility.js';

export async function captureGuiAccessibilityAudit(webContents) {
  const session = webContents.debugger;
  const wasAttached = session.isAttached();
  if (!wasAttached) session.attach('1.3');
  let enabled = false;
  try {
    await session.sendCommand('Accessibility.enable');
    enabled = true;
    const { nodes } = await session.sendCommand('Accessibility.getFullAXTree');
    return { ...summarizeAccessibilityTree(nodes), navigationLandmarks: summarizeNavigationLandmarks(nodes) };
  } finally {
    if (enabled) await session.sendCommand('Accessibility.disable').catch(() => {});
    if (!wasAttached && session.isAttached()) session.detach();
  }
}

export function assessGuiAccessibilityAudit(audit) {
  return ['mainView', 'settingsView'].every((name) => {
    const view = audit?.[name];
    return Number.isInteger(view?.inspectedCount) && view.inspectedCount > 0
      && Array.isArray(view.unnamed) && view.unnamed.length === 0
      && view.navigationLandmarks?.count === 1 && view.navigationLandmarks.unnamedCount === 0;
  });
}

export function assessGuiAccessibleNames(dom, chromium) {
  return ['mainView', 'settingsView', 'mountedDom'].every((name) =>
    Array.isArray(dom?.[name]?.unnamed) && dom[name].unnamed.length === 0)
    && dom.viewRestored === true && assessGuiAccessibilityAudit(chromium)
    && assessGuiDialogAccessibilityAudit(chromium);
}
