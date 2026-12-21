import { summarizeDialogAccessibilityTree } from './accessibility-tree-audit.js';
import { selectDialogAccessibilityProbes } from './gui-dialog-probe-selection.js';

// 実ツリーを取得しない項目も、名前の参照先と構造を実DOMで調べる。
function readDialogProbeRecords() {
  return [...document.querySelectorAll('dialog')].map((dialog) => {
    const references = (dialog.getAttribute('aria-labelledby') ?? '').trim().split(/\s+/u).filter(Boolean);
    const named = Boolean(dialog.getAttribute('aria-label')?.trim()) || (references.length > 0
      && references.every((id) => document.getElementById(id)?.textContent?.trim()));
    const controls = [...dialog.querySelectorAll('button, input, select, textarea, a[href], [role]')].map((control) => [
      control.tagName, control.getAttribute('type') ?? '', control.getAttribute('role') ?? '',
      control.hasAttribute('disabled'), control.hasAttribute('autofocus'), control.hasAttribute('aria-expanded'),
    ]);
    return { id: dialog.id, valid: named, confirmation: dialog.matches('.confirmation-dialog'),
      signature: JSON.stringify([[...dialog.classList].sort(), dialog.getAttribute('role') ?? '', controls]) };
  });
}

export async function captureGuiDialogAccessibilityAudit(webContents, { closeConfirmation, settleFrames = true,
  closeMethod = 'escape', mode = 'full' }) {
  const debuggerSession = webContents.debugger;
  const wasAttached = debuggerSession.isAttached();
  if (!wasAttached) debuggerSession.attach('1.3');
  let enabled = false;
  try {
    await debuggerSession.sendCommand('Accessibility.enable');
    enabled = true;
    const expectedDialogIds = await webContents.executeJavaScript(
      "[...document.querySelectorAll('dialog')].map((dialog) => dialog.id)", true);
    const expectedConfirmationDialogIds = await webContents.executeJavaScript(
      "[...document.querySelectorAll('dialog.confirmation-dialog')].map((dialog) => dialog.id)", true);
    const dialogProbeRecords = mode === 'representative'
      ? await webContents.executeJavaScript('(' + readDialogProbeRecords.toString() + ')()', true) : null;
    const probeIds = mode === 'representative' ? selectDialogAccessibilityProbes(dialogProbeRecords, mode) : expectedDialogIds;
    if (mode !== 'representative' && mode !== 'full') throw new TypeError('Invalid dialog accessibility probe mode.');
    const dialogs = [];
    const confirmationDialogs = [];
    for (const id of probeIds) {
      const hiddenBefore = await webContents.executeJavaScript(`(async () => {
        const dialog = document.getElementById(${JSON.stringify(id)});
        if (!dialog || dialog.open) throw new Error('Dialog AX probe requires a closed, identified dialog: ' + ${JSON.stringify(id)});
        const hiddenBefore = dialog.hidden;
        dialog.hidden = false;
        dialog.showModal();
        await ${settleFrames ? 'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))' : 'new Promise((resolve) => setTimeout(resolve, 0))'};
        return hiddenBefore;
      })()`, true);
      try {
        const { nodes } = await debuggerSession.sendCommand('Accessibility.getFullAXTree');
        const state = await webContents.executeJavaScript(`(() => {
          const dialog = document.getElementById(${JSON.stringify(id)});
          const style = dialog ? getComputedStyle(dialog) : null;
          return { classNames: dialog ? [...dialog.classList].filter((name) => /^[a-z][a-z0-9-]{0,63}$/u.test(name)).slice(0, 8) : [],
            hidden: dialog?.hidden === true, open: dialog?.open === true,
            role: dialog?.getAttribute('role') ?? '', hasAriaLabel: Boolean(dialog?.getAttribute('aria-label')),
            hasAriaLabelledby: Boolean(dialog?.getAttribute('aria-labelledby')),
            display: style?.display ?? '', visibility: style?.visibility ?? '',
            hiddenAncestor: Boolean(dialog?.parentElement?.closest('[hidden]')),
            ariaHiddenAncestorCount: dialog ? [...document.querySelectorAll('[aria-hidden="true"]')]
              .filter((ancestor) => ancestor.contains(dialog)).length : 0 };
        })()`, true);
        dialogs.push({ id, state, ...summarizeDialogAccessibilityTree(nodes) });
        const confirmationState = await webContents.executeJavaScript(`(() => {
          const dialog = document.getElementById(${JSON.stringify(id)});
          if (!dialog.matches('.confirmation-dialog')) return null;
          const cancel = dialog.querySelector('[autofocus]');
          const danger = dialog.querySelector('button.danger');
          return { id: dialog.id, cancelId: cancel?.id ?? null, dangerId: danger?.id ?? null,
            activeElementId: document.activeElement?.id ?? null,
            initialFocusIsCancel: Boolean(cancel && cancel.tagName === 'BUTTON'
              && document.activeElement === cancel && !danger?.hasAttribute('autofocus')) };
        })()`, true);
        if (confirmationState) {
          const closes = await closeConfirmation(id);
          confirmationDialogs.push({ ...confirmationState, [closeMethod === 'escape' ? 'escapeCloses' : 'cancelCloses']: closes });
        }
      } finally {
        await webContents.executeJavaScript(`(() => {
          const dialog = document.getElementById(${JSON.stringify(id)});
          if (dialog?.open) dialog.close();
          if (dialog && typeof ${JSON.stringify(hiddenBefore)} === 'boolean') dialog.hidden = ${JSON.stringify(hiddenBefore)};
        })()`, true);
      }
    }
    return { expectedDialogIds, dialogs, expectedConfirmationDialogIds, confirmationDialogs,
      ...(dialogProbeRecords ? { dialogProbeMode: mode, dialogProbeRecords } : {}) };
  } finally {
    if (enabled) await debuggerSession.sendCommand('Accessibility.disable').catch(() => {});
    if (!wasAttached && debuggerSession.isAttached()) debuggerSession.detach();
  }
}

export function assessGuiDialogAccessibilityAudit(audit, closeMethod = 'escape') {
  const matches = (expected, actual) => Array.isArray(expected) && Array.isArray(actual)
    && new Set(expected).size === expected.length && expected.every((id) => typeof id === 'string' && id.length > 0)
    && actual.length === expected.length && new Set(actual.map(({ id }) => id)).size === actual.length
    && expected.every((id) => actual.some((entry) => entry.id === id));
  let expectedProbes = audit?.expectedDialogIds;
  if (audit?.dialogProbeMode === 'representative') {
    try {
      if (!matches(audit.expectedDialogIds, audit.dialogProbeRecords)) return false;
      expectedProbes = selectDialogAccessibilityProbes(audit.dialogProbeRecords);
      if (!audit.dialogProbeRecords.filter((record) => record.confirmation).every((record) =>
        audit.expectedConfirmationDialogIds.includes(record.id))
          || !audit.expectedConfirmationDialogIds.every((id) => expectedProbes.includes(id))) return false;
    } catch { return false; }
  } else if (audit?.dialogProbeMode && audit.dialogProbeMode !== 'full') return false;
  return Boolean(audit?.expectedDialogIds?.length && matches(expectedProbes, audit.dialogs)
    && matches(audit.expectedConfirmationDialogIds, audit.confirmationDialogs)
    && audit.expectedConfirmationDialogIds.length > 0
    && audit.expectedConfirmationDialogIds.every((id) => audit.expectedDialogIds.includes(id))
    && audit.dialogs.every((dialog) => dialog.dialogCount === 1 && dialog.dialogNames?.length === 1
      && dialog.unnamedDialogs?.length === 0 && dialog.interactive?.unnamed?.length === 0)
    && audit.confirmationDialogs.every((confirmation) => confirmation.initialFocusIsCancel === true
      && confirmation[closeMethod === 'escape' ? 'escapeCloses' : 'cancelCloses'] === true));
}

export function requestGuiDialogCancel(webContents, id) {
  return webContents.executeJavaScript(`(async () => {
    const dialog = document.getElementById(${JSON.stringify(id)});
    if (!dialog?.open || typeof dialog.requestClose !== 'function') return false;
    return new Promise((resolve) => {
      const finish = () => { clearTimeout(timer); dialog.removeEventListener('close', onClose); resolve(!dialog.open); };
      const onClose = () => finish();
      const timer = setTimeout(finish, 1000);
      dialog.addEventListener('close', onClose, { once: true });
      dialog.requestClose();
    });
  })()`, true);
}

