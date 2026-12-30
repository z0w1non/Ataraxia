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
    shown = tooltip?.hidden === false && Boolean(text) && text === locale.targetLocale.gui_search_syntax + ' · Ctrl+K'
      && (trigger.getAttribute('aria-describedby') ?? '').split(/\s+/u).includes('shared-tooltip');
  } finally {
    trigger.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }));
  }
  return { shown, restored: tooltip?.hidden === true && trigger.getAttribute('aria-describedby') === previous, text };
}

export function inspectKeyboardTooltip() {
  const trigger = document.querySelector('#project-session-search');
  const tooltip = document.querySelector('#shared-tooltip');
  const previousFocus = document.activeElement;
  const previousDescription = trigger.getAttribute('aria-describedby');
  // 非表示WindowではDOMのfocus()だけではfocusinが配送されない。
  const syntheticFocus = !document.hasFocus();
  try {
    trigger.focus();
    if (syntheticFocus) trigger.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const focused = document.activeElement === trigger && !tooltip.hidden
      && (trigger.getAttribute('aria-describedby') ?? '').split(/\s+/u).includes('shared-tooltip');
    trigger.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: 80, clientY: 80 }));
    trigger.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }));
    const retained = !tooltip.hidden;
    trigger.blur();
    if (syntheticFocus) trigger.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    const dismissed = tooltip.hidden && trigger.getAttribute('aria-describedby') === previousDescription;
    return { focused, retained, dismissed, syntheticFocus, passed: focused && retained && dismissed };
  } finally {
    trigger.blur();
    previousFocus?.focus?.();
  }
}

export function inspectTooltipExclusivity() {
  const session = document.querySelector('[data-session-preview="true"]');
  const help = document.querySelector('#project-session-search');
  const preview = document.querySelector('#session-hover-preview');
  const tooltip = document.querySelector('#shared-tooltip');
  if (!session || !help || !preview || !tooltip) return { passed: false };
  const over = (target) => target.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: 80, clientY: 80 }));
  const out = (target) => target.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }));
  try {
    over(session);
    const previewShown = !preview.hidden && tooltip.hidden;
    const previewStyle = getComputedStyle(preview);
    over(help);
    const helpReplacesPreview = preview.hidden && !tooltip.hidden;
    const contentStyle = getComputedStyle(tooltip.querySelector('.help-tooltip-content'));
    const properties = ['backgroundColor', 'color', 'fontSize', 'lineHeight', 'paddingTop', 'paddingRight',
      'paddingBottom', 'paddingLeft', 'borderTopColor', 'borderTopWidth', 'borderTopLeftRadius'];
    const appearanceMatches = properties.every(property => previewStyle[property] === contentStyle[property]);
    over(session);
    const previewReplacesHelp = !preview.hidden && tooltip.hidden;
    out(help);
    const staleLeaveIgnored = !preview.hidden;
    out(session);
    const closed = preview.hidden && tooltip.hidden;
    return { previewShown, helpReplacesPreview, previewReplacesHelp, staleLeaveIgnored, closed, appearanceMatches,
      passed: previewShown && helpReplacesPreview && previewReplacesHelp && staleLeaveIgnored && closed && appearanceMatches };
  } finally { out(session); out(help); }
}
