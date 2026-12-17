export async function inspectSessionSearchTooltip() {
  const trigger = document.querySelector('#project-session-search');
  const locale = await window.ataraxia.ui.getLocale();
  const previous = trigger.getAttribute('aria-describedby');
  trigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: 120, clientY: 160 }));
  const tooltip = document.querySelector('#shared-tooltip');
  let shown = false;
  let text = '';
  try {
    text = tooltip?.querySelector?.('.help-tooltip-content')?.textContent?.trim() ?? tooltip?.textContent?.trim() ?? '';
    shown = tooltip?.hidden === false && Boolean(text) && text === locale.targetLocale.gui_search_syntax
      && (trigger.getAttribute('aria-describedby') ?? '').split(/\s+/u).includes('shared-tooltip');
  } finally {
    trigger.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }));
  }
  return { shown, restored: tooltip?.hidden === true && trigger.getAttribute('aria-describedby') === previous, text };
}
