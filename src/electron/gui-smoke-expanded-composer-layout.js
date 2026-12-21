// Runs in the renderer at 200% zoom in both visible and hidden smoke tests.
export async function inspectExpandedComposerZoomLayout() {
  const input = document.querySelector('#conversation-request');
  const trigger = document.querySelector('#expand-composer');
  const dialog = document.querySelector('#expanded-composer-dialog');
  if (!input || input.disabled || !trigger || !dialog) throw new Error('Expanded Composer zoom layout target is unavailable.');
  const originalDraft = input.value;
  try {
    input.value = 'Zoom layout sample first line\nZoom layout sample second line';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    trigger.focus();
    trigger.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (!dialog.open) throw new Error('Expanded Composer did not open for the 200 percent layout sample.');
    dialog.querySelector('.dialog-actions')?.scrollIntoView({ block: 'nearest' });
    const rect = dialog.getBoundingClientRect();
    const closeElement = dialog.querySelector('#expanded-composer-close');
    const closeRect = closeElement?.getBoundingClientRect();
    const result = { viewport: { width: innerWidth, height: innerHeight }, zoomFactor: 2,
      dialog: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        scroll: { clientHeight: dialog.clientHeight, scrollHeight: dialog.scrollHeight, scrollTop: dialog.scrollTop } },
      close: closeRect ? { left: closeRect.left, right: closeRect.right, top: closeRect.top, bottom: closeRect.bottom,
        compact: closeElement.matches('.icon-button[data-icon="dialog-close"]')
          && ['transparent', 'rgba(0, 0, 0, 0)'].includes(getComputedStyle(closeElement).backgroundColor),
        reachable: closeRect.width > 0 && closeRect.height > 0
          && closeRect.left >= rect.left && closeRect.right <= rect.right
          && closeRect.top >= Math.max(0, rect.top) && closeRect.bottom <= Math.min(innerHeight, rect.bottom) } : null,
      boxSizing: getComputedStyle(dialog).boxSizing };
    closeElement?.click();
    const deadline = Date.now() + 1000;
    while (Date.now() < deadline && (dialog.open || document.activeElement !== trigger)) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    result.focusReturned = !dialog.open && document.activeElement === trigger;
    input.value = originalDraft;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    result.draftRestored = input.value === originalDraft;
    return result;
  } finally {
    if (dialog.open) dialog.querySelector('#expanded-composer-close')?.click();
    if (input.value !== originalDraft) {
      input.value = originalDraft;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
}
