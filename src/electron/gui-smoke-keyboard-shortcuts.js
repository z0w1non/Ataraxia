export async function inspectKeyboardShortcutsDialog() {
  const dialog = document.querySelector('#keyboard-shortcuts-dialog');
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !dialog.open) await new Promise((resolve) => setTimeout(resolve, 15));
  const opened = dialog.open && dialog.matches(':modal');
  const close = document.querySelector('#keyboard-shortcuts-close');
  try {
    close?.click();
    return opened && !dialog.open;
  } finally {
    if (dialog.open) dialog.close();
  }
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
    trigger.click();
    if (dialog.open) dialog.close();
  }
  return { modalTooltipTopLayer, modalTooltipRestored, dialogOperated: opened && !dialog.open };
}
export function inspectKeyboardCommands() {
  const settings = document.querySelector('#settings-panel');
  const conversation = document.querySelector('#conversation-panel');
  const toggle = document.querySelector('#settings-view-toggle');
  const settingsSearch = document.querySelector('#settings-search');
  const sessionSearch = document.querySelector('#project-session-search');
  const composer = document.querySelector('#conversation-request');
  if (![settings, conversation, toggle, settingsSearch, sessionSearch, composer].every(Boolean)) {
    throw new Error('Keyboard controls missing.');
  }
  const original = { value: composer.value, start: composer.selectionStart, end: composer.selectionEnd };
  const dispatch = (target, key) => {
    const event = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  let submitObserved = false;
  const captureSubmit = (event) => { event.preventDefault(); event.stopImmediatePropagation(); submitObserved = true; };
  try {
    if (!settings.hidden) document.querySelector('#settings-close').click();
    const toggleHandled = dispatch(document.body, ',');
    const settingsOpened = toggleHandled && !settings.hidden && conversation.hidden
      && document.activeElement === settingsSearch && toggle.getAttribute('aria-expanded') === 'true';
    dispatch(document.body, ',');
    const conversationOpened = settings.hidden && !conversation.hidden && toggle.getAttribute('aria-expanded') === 'false';
    dispatch(settingsSearch, 'k');
    const searchFocused = document.activeElement === sessionSearch && settings.hidden;
    dispatch(settingsSearch, 'l');
    const requestFocused = document.activeElement === composer && settings.hidden;
    composer.value = 'format me'; composer.setSelectionRange(0, composer.value.length);
    const boldHandled = dispatch(composer, 'b');
    const boldApplied = boldHandled && composer.value === '**format me**'
      && composer.selectionStart === 2 && composer.selectionEnd === 11;
    composer.setSelectionRange(2, 11);
    const inlineHandled = dispatch(composer, 'k');
    const inlineApplied = inlineHandled && composer.value === '**' + String.fromCharCode(96) + 'format me' + String.fromCharCode(96) + '**'
      && composer.selectionStart === 3 && composer.selectionEnd === 12;
    document.addEventListener('submit', captureSubmit, true);
    composer.focus();
    const sendHandled = dispatch(composer, 'Enter');
    return { settingsOpened, conversationOpened, searchFocused, requestFocused, boldApplied, inlineApplied,
      ctrlEnterSubmitted: sendHandled && submitObserved };
  } finally {
    document.removeEventListener('submit', captureSubmit, true);
    if (!settings.hidden) document.querySelector('#settings-close')?.click();
    composer.value = original.value;
    composer.setSelectionRange(original.start, original.end);
  }
}
export function assessEmojiPickerOperations(result) {
  return Boolean(result?.opened && result.cancelled && result.labelsMatch && result.noSubmit && result.historyUnchanged
    && Array.isArray(result.selections) && result.selections.length === 50
    && result.selections.every((item) => item.inserted && item.caretRestored && item.focusReturned && item.dialogClosed));
}

export function inspectEmojiPickerOperations(expectedLabels = '顔・感情|手・動作|記号・確認|自然|食べ物・飲み物|道具・作業') {
  const get = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Emoji picker control missing: ' + selector);
    return element;
  };
  const composer = get('#conversation-request');
  const dialog = get('#emoji-picker-dialog');
  const open = get('#emoji-picker-open');
  const close = get('#emoji-picker-close');
  const original = { value: composer.value, start: composer.selectionStart, end: composer.selectionEnd };
  const history = () => document.querySelectorAll('#conversation-entries > li').length;
  const before = history();
  let submitted = false;
  const capture = (event) => { event.preventDefault(); event.stopImmediatePropagation(); submitted = true; };
  document.addEventListener('submit', capture, true);
  try {
    const mask = getComputedStyle(open, '::before');
    const iconLoaded = (mask.maskImage || mask.webkitMaskImage || '').includes('emoji-picker.svg');
    composer.value = 'prefix this suffix'; composer.setSelectionRange(7, 11);
    open.click();
    const openedForCancel = dialog.open;
    close.click();
    const cancelled = openedForCancel && !dialog.open && composer.value === 'prefix this suffix'
      && composer.selectionStart === 7 && composer.selectionEnd === 11 && document.activeElement === composer && !submitted;
    open.click();
    const categories = [...document.querySelectorAll('#emoji-picker-categories > .emoji-picker-category')];
    const options = [...document.querySelectorAll('#emoji-picker-categories button[data-emoji]')];
    const optionsHaveNoExtraIcons = options.every((option) => ['::before', '::after'].every((pseudo) =>
      getComputedStyle(option, pseudo).content === 'none'));
    const initialFocus = document.activeElement?.dataset?.emoji === '😀';
    const opened = dialog.open && !open.disabled && iconLoaded && categories.length === 6 && initialFocus && optionsHaveNoExtraIcons;
    const labelsMatch = categories.map((group) => group.querySelector('h4')?.textContent).join('|') === expectedLabels;
    const selections = options.map((button, index) => {
      if (index > 0) open.click();
      composer.value = 'prefix this suffix'; composer.setSelectionRange(7, 11);
      const emoji = button.dataset.emoji;
      button.click();
      return { inserted: composer.value === 'prefix ' + emoji + ' suffix',
        caretRestored: composer.selectionStart === 7 + emoji.length && composer.selectionEnd === 7 + emoji.length,
        focusReturned: document.activeElement === composer, dialogClosed: !dialog.open };
    });
    return { opened, cancelled, labelsMatch, iconLoaded, initialFocus, categoryCount: categories.length,
      optionCount: options.length, noSubmit: !submitted, historyUnchanged: history() === before, selections };
  } finally {
    if (dialog.open) close.click();
    document.removeEventListener('submit', capture, true);
    composer.value = original.value;
    composer.setSelectionRange(original.start, original.end);
  }
}
