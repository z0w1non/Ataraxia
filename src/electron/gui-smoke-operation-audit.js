// Shared smoke operation instrumentation.
export function installGuiSmokeOperationAudit({ reviewOnly = false } = {}) {
// GUI検証では保存ボタンを操作する。取消の照合中は呼び出し側が自動操作を停止する。
if (typeof MutationObserver !== 'undefined') {
  const settingsReviewObserver = new MutationObserver(() => {
    const dialog = document.querySelector('#settings-change-review[open]');
    if (dialog && !window.__ataraxiaGuiSmokeManualSettingsReview) dialog.querySelector('[data-settings-review="save"]')?.click();
  });
  settingsReviewObserver.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
  if (reviewOnly) window.__ataraxiaGuiSmokeReviewObserver = settingsReviewObserver;
}
if (reviewOnly) return;
const selector = 'button, input, select, textarea, summary, a, [role="button"], [role="tab"], [role="option"], [role="treeitem"]';
const events = ['click', 'focusin', 'input', 'change'];
const operationEvents = new Set(['click', 'input', 'change']);
const stateClasses = new Set(['active', 'selected', 'open', 'closed', 'expanded', 'collapsed', 'hidden', 'disabled',
  'focused', 'focus-visible', 'busy', 'loading', 'pending', 'checked', 'valid', 'invalid']);
const stableKeyFor = (element) => element.id ? 'id:' + element.id : element.getAttribute('data-action')
  ? 'action:' + element.getAttribute('data-action')
  : element.matches('button[data-emoji]') && element.dataset.emoji
    ? 'emoji:' + [...element.dataset.emoji].map((character) => character.codePointAt(0).toString(16)).join('-')
    : element.matches('#model-profile-media-types input[type="checkbox"]') && ['image', 'audio'].includes(element.value)
      ? 'model-profile-media:' + element.value
  : element.tagName.toLowerCase() === 'summary' && element.closest('details')?.id
    ? 'summary:' + element.closest('details').id : null;
const observed = new WeakMap();
const inspected = new WeakMap();
const stableKeys = new WeakMap();
const elements = new Set();
const rememberElement = (element) => {
  elements.add(element);
  if (!stableKeys.has(element)) stableKeys.set(element, stableKeyFor(element));
};
for (const element of document.querySelectorAll(selector)) rememberElement(element);
for (const type of events) document.addEventListener(type, (event) => {
  const target = event.target instanceof Element ? event.target.closest(selector) : null;
  if (!target) return;
  rememberElement(target);
  const reached = observed.get(target) ?? new Set();
  reached.add(type);
  observed.set(target, reached);
}, true);
window.__ataraxiaGuiSmokeMarkInspected = (selector, assertionId, passed) => {
  const element = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (!element || !element.isConnected || typeof assertionId !== 'string'
      || !/^[a-z0-9][a-z0-9-]{0,79}$/u.test(assertionId) || passed !== true) {
    throw new Error('GUI smoke inspection must reference a connected control and a passed stable assertion.');
  }
  rememberElement(element);
  const assertions = inspected.get(element) ?? new Set();
  assertions.add(assertionId);
  inspected.set(element, assertions);
  return true;
};
window.__ataraxiaGuiSmokeOperationCoverage = () => {
  // 同じ監査内では画面状態を変更しないため、可視性と祖先判定を共有する。
  const snapshots = new Map();
  for (const element of elements) {
    const connected = element.isConnected;
    const hidden = Boolean(element.hidden || element.closest('[hidden]'));
    const closedDialog = Boolean(element.closest('dialog:not([open])'));
    const collapsed = element.tagName.toLowerCase() !== 'summary' && Boolean(element.closest('details:not([open])'));
    const cssVisible = connected && element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const state = element.disabled ? 'disabled'
      : hidden ? 'hidden-attribute' : closedDialog ? 'closed-dialog'
        : collapsed ? 'collapsed-disclosure' : !cssVisible ? 'css-hidden' : 'visible';
    snapshots.set(element, { hidden, state: connected ? state : 'detached',
      visible: Boolean(cssVisible && !closedDialog && !collapsed) });
    if (!connected) continue;
    if (state === 'visible') continue;
    const assertion = 'gui-smoke-' + state;
    const assertions = inspected.get(element) ?? new Set();
    assertions.add(assertion);
    inspected.set(element, assertions);
  }
  const controls = [...elements].map((element, index) => ({
    id: element.id || null,
    key: element.id || element.getAttribute('data-action') || (element.tagName.toLowerCase() === 'summary'
      ? 'summary:' + (element.closest('details')?.id || 'unidentified') : element.tagName.toLowerCase() + '-' + (index + 1)),
    stableKey: stableKeys.get(element) ?? stableKeyFor(element),
    tag: element.tagName.toLowerCase(),
    type: element.getAttribute('type'),
    events: [...(observed.get(element) ?? [])].sort(),
    inspections: [...(inspected.get(element) ?? [])].sort(),
    disabled: Boolean(element.disabled),
    readOnly: Boolean(element.readOnly),
    hidden: snapshots.get(element).hidden,
    operationState: snapshots.get(element).state,
    operationContext: element.closest('dialog[id], form[id], details[id], [data-view][id]')?.id ?? null,
    operationPath: (() => {
      const path = [];
      for (let node = element; node && path.length < 8; node = node.parentElement) {
        path.push({ tag: node.tagName.toLowerCase(), id: node.id || null,
          role: node.getAttribute('role'), action: node.getAttribute('data-action'), classes: [...node.classList],
          dataAttributes: node.getAttributeNames().filter((name) => name.startsWith('data-')).sort() });
      }
      return path;
    })(),
    visible: snapshots.get(element).visible,
  }));
  const detachedControls = controls.filter((control) => control.operationState === 'detached');
  const currentControls = controls.filter((control) => control.operationState !== 'detached');
  const operated = currentControls.filter((control) => control.events.some((event) => operationEvents.has(event))).length;
  return { controlCount: currentControls.length, historicalElementReferenceCount: controls.length,
    detachedControlCount: detachedControls.length,
    unverifiedCurrentControlCount: currentControls.filter((control) => !control.events.some((event) => operationEvents.has(event))
      && control.inspections.length === 0).length,
    operatedControlCount: operated,
    unoperatedControlCount: currentControls.length - operated,
    visibleEnabledControlCount: currentControls.filter((control) => control.visible && !control.disabled).length,
    operatedVisibleEnabledControlCount: currentControls.filter((control) => control.visible && !control.disabled
      && control.events.some((event) => operationEvents.has(event))).length,
    unoperatedVisibleEnabledControlCount: currentControls.filter((control) => control.visible && !control.disabled
      && !control.events.some((event) => operationEvents.has(event))).length,
    unverifiedVisibleEnabledControlCount: currentControls.filter((control) => control.visible && !control.disabled
      && !control.events.some((event) => operationEvents.has(event)) && !control.inspections.length).length,
    inspectedControlCount: currentControls.filter((control) => control.inspections.length > 0).length,
    inspectedControlIds: currentControls.filter((control) => control.inspections.length > 0 && control.id).map((control) => control.id).sort(),
    hiddenOrDetachedControlCount: currentControls.filter((control) => !control.visible).length,
    controls: currentControls, detachedControls };
};
window.__ataraxiaGuiSmokeSetValue = (selector, value) => {
  const control = typeof selector === 'string' ? document.querySelector(selector) : selector;
  if (!control || control.disabled || control.readOnly) throw new Error('GUI smoke input is unavailable: ' + selector);
  control.value = String(value);
  control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
  return control.value;
};
window.__ataraxiaGuiSmokeSetChecked = (selector, checked) => {
  const control = document.querySelector(selector);
  if (!(control instanceof HTMLInputElement) || control.type !== 'checkbox' || control.disabled) {
    throw new Error('GUI smoke checkbox is unavailable: ' + selector);
  }
  control.checked = checked === true;
  control.dispatchEvent(new Event('change', { bubbles: true }));
  return control.checked;
};
}

export function assessGuiOperationCoverage(coverage) {
  if (!Number.isSafeInteger(coverage?.controlCount) || coverage.controlCount < 1
      || coverage.unverifiedCurrentControlCount !== 0 || !Array.isArray(coverage.controls)
      || coverage.controls.length !== coverage.controlCount) return false;
  const states = ['visible', 'disabled', 'hidden-attribute', 'closed-dialog', 'collapsed-disclosure', 'css-hidden'];
  return coverage.controls.every((control) => control && states.includes(control.operationState)
    && Array.isArray(control.events) && control.events.every((event) => ['click', 'input', 'change', 'focusin'].includes(event))
    && Array.isArray(control.inspections) && control.inspections.every((id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/u.test(id))
    && (control.events.some((event) => ['click', 'input', 'change'].includes(event)) || control.inspections.length > 0));
}
