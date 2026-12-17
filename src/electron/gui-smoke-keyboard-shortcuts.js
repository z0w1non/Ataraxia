export async function inspectKeyboardShortcutsDialog() {
  const dialog = document.querySelector('#keyboard-shortcuts-dialog');
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !dialog.open) await new Promise((resolve) => setTimeout(resolve, 15));
  const opened = dialog.open && dialog.matches(':modal');
  dialog.close();
  return opened && !dialog.open;
}

export function inspectModalTooltip() {
  const dialog = document.querySelector('#keyboard-shortcuts-dialog');
  if (dialog.open) throw new Error('Keyboard shortcuts dialog is already open.');
  dialog.showModal();
  const trigger = dialog.querySelector('#keyboard-shortcuts-close');
  const previous = trigger.getAttribute('data-tooltip');
  let modalTooltipTopLayer = false;
  let modalTooltipRestored = false;
  const opened = dialog.open && dialog.matches(':modal');
  try {
    trigger.dataset.tooltip = 'Synthetic modal help';
    trigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: 120, clientY: 160 }));
    const tooltip = document.querySelector('#shared-tooltip');
    modalTooltipTopLayer = tooltip?.matches(':popover-open') === true && dialog.contains(tooltip)
      && tooltip.getBoundingClientRect().width > 0 && tooltip.textContent === 'Synthetic modal help';
    trigger.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }));
    modalTooltipRestored = tooltip?.hidden === true && !tooltip.matches(':popover-open');
  } finally {
    if (previous === null) trigger.removeAttribute('data-tooltip');
    else trigger.setAttribute('data-tooltip', previous);
    dialog.close();
  }
  return { modalTooltipTopLayer, modalTooltipRestored, dialogOperated: opened && !dialog.open };
}
