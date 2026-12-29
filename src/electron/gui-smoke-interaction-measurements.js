export const INTERACTION_OPERATION_STEPS = Object.freeze({
  'input-draft': Object.freeze(['focus', 'enter-text']),
  'conversation-edit-cancel': Object.freeze(['open-menu', 'open-edit', 'cancel']),
});

// This function is serialized into the synthetic smoke renderer.
export function installInteractionMeasurements() {
  const selectors = {
    project: '#project-list', session: '[data-session-select]', conversation: '#conversation-entries',
    input: '#conversation-form', settings: '#settings-panel',
    approval: '.pending-workspace-change-review[open], #command-approval-dialog[open]',
  };
  const visible = (element) => Boolean(element?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
    && element.getClientRects().length);
  const controls = 'button, input, select, textarea, summary, a[href], [role="tab"], [role="button"]';
  const samples = {};
  const timings = [];
  const operations = [];
  let restoreSidebar = false;
  const restoreNavigation = () => {
    if (restoreSidebar) {
      document.querySelector('#workspace-project-close')?.click();
      restoreSidebar = false;
    }
  };
  const capture = (state) => {
    if (!['normal', 'running', 'approval', 'failed'].includes(state)) throw new TypeError('Invalid interaction state.');
    if (Object.hasOwn(samples, state)) throw new Error('Interaction state was already captured: ' + state);
    samples[state] = Object.fromEntries(Object.entries(selectors).map(([scope, selector]) => {
      const roots = [...document.querySelectorAll(selector)];
      const elements = new Set(roots.flatMap((root) => [
        ...(root.matches(controls) ? [root] : []), ...root.querySelectorAll(controls)
      ]));
      return [scope, { visible: [...elements].filter(visible).length,
        enabled: [...elements].filter((element) => visible(element) && !element.disabled).length }];
    }));
    return samples[state];
  };
  const nextFrame = () => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      cancelAnimationFrame(frame);
      reject(new Error('Interaction frame timed out.'));
    }, 3000);
    const frame = requestAnimationFrame(() => { clearTimeout(timeout); resolve(); });
  });
  const waitForRender = async (id, ready) => {
    // Wait for the DOM state and a subsequent frame so layout can be presented.
    const deadline = performance.now() + 3000;
    do {
      await nextFrame();
      if (ready()) break;
    } while (performance.now() < deadline);
    if (!ready()) throw new Error('Interaction did not reach its DOM state: ' + id);
    await nextFrame();
    if (!ready()) throw new Error('Interaction did not reach its DOM state: ' + id);
  };
  const measureClick = async (id, target, ready) => {
    if (timings.some((entry) => entry.id === id)) throw new Error('Interaction was already measured: ' + id);
    if (!target || !target.checkVisibility({ checkVisibilityCSS: true }) || target.disabled) {
      throw new Error('Interaction target is unavailable: ' + id);
    }
    const started = performance.now();
    target.click();
    await waitForRender(id, ready);
    timings.push({ id, clicks: 1, elapsed_ms: performance.now() - started });
  };
  const measureNavigation = async () => {
    const toggle = document.querySelector('#settings-view-toggle');
    const panel = document.querySelector('#settings-panel');
    if (!panel?.hidden) throw new Error('Settings must initially be closed.');
    const workspace = document.querySelector('#secondary-view');
    if (workspace?.dataset.sidebarOpen === 'false') {
      const openSidebar = document.querySelector('#workspace-project-toggle');
      if (!openSidebar || openSidebar.disabled) throw new Error('Project panel cannot be opened.');
      openSidebar.click();
      restoreSidebar = true;
      try { await waitForRender('project-panel-open', () => workspace.dataset.sidebarOpen === 'true'); }
      catch (error) { restoreNavigation(); throw error; }
    }
    try {
      await measureClick('settings-open', toggle, () => !panel.hidden);
      const background = document.querySelector('#settings-tab-background');
      await measureClick('settings-background', background, () => background.getAttribute('aria-selected') === 'true');
      const tab = document.querySelector('#settings-tab-display');
      await measureClick('settings-display', tab, () => tab.getAttribute('aria-selected') === 'true');
    } finally {
      if (!panel.hidden) await measureClick('settings-close', document.querySelector('#settings-close'), () => panel.hidden);
    }
    for (const scope of ['project', 'session']) {
      const trigger = [...document.querySelectorAll(`[data-${scope}-actions-trigger]`)]
        .find((element) => visible(element.parentElement));
      const menu = document.getElementById(trigger?.getAttribute('popovertarget'));
      try {
        await measureClick(`${scope}-menu`, trigger, () => Boolean(menu?.matches(':popover-open') && visible(menu)));
      } finally { if (menu?.matches(':popover-open')) menu.hidePopover(); }
    }
  };
  const recordOperation = (id, steps, started) => {
    operations.push({ id, steps: [...steps], elapsed_ms: performance.now() - started });
  };
  // Count logical UI actions. Text entry is one input operation, independent of character count.
  const measureConversationInput = async (expectedBody) => {
    const input = document.querySelector('#conversation-request');
    const query = [...document.querySelectorAll('#conversation-entries li[data-entry-kind="user_query"]')].at(-1);
    if (typeof expectedBody !== 'string' || !expectedBody || query?.dataset.tokenCountBody !== expectedBody
        || !visible(input) || input.disabled || !visible(query)
        || document.querySelector('.conversation-query-edit-dialog[open], [data-conversation-entry-context-menu="true"]')) {
      throw new Error('Conversation interaction fixture is not ready.');
    }
    const originalFocus = document.activeElement;
    const originalDraft = input.value;
    const steps = [];
    try {
      let started = performance.now();
      input.click();
      input.focus();
      await waitForRender('input-focus', () => document.activeElement === input);
      steps.push('focus');
      input.value = 'Synthetic unsent interaction draft';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await waitForRender('input-draft', () => input.value === 'Synthetic unsent interaction draft'
        && !document.querySelector('#conversation-submit')?.disabled);
      steps.push('enter-text');
      recordOperation('input-draft', steps, started);
      input.value = originalDraft;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await waitForRender('input-restore', () => input.value === originalDraft);
      const editSteps = [];
      started = performance.now();
      query.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 8, clientY: 8 }));
      const menu = () => query.querySelector('[data-conversation-entry-context-menu="true"]');
      await waitForRender('conversation-menu', () => visible(menu()));
      editSteps.push('open-menu');
      const edit = menu().querySelector('[data-edit-conversation-query="true"]');
      if (!edit || edit.disabled) throw new Error('Conversation edit is unavailable.');
      edit.click();
      const dialog = () => document.querySelector('.conversation-query-edit-dialog[open]');
      await waitForRender('conversation-edit', () => visible(dialog()));
      if (dialog().querySelector('textarea')?.value !== expectedBody) throw new Error('Conversation edit target changed.');
      editSteps.push('open-edit');
      const cancel = dialog().querySelector('[data-icon="dialog-close"]');
      if (!cancel || cancel.disabled) throw new Error('Conversation edit cancellation is unavailable.');
      cancel.click();
      await waitForRender('conversation-cancel', () => !dialog());
      if (query.dataset.tokenCountBody !== expectedBody) throw new Error('Conversation changed during cancellation.');
      editSteps.push('cancel');
      recordOperation('conversation-edit-cancel', editSteps, started);
    } finally {
      if (input.value !== originalDraft) {
        input.value = originalDraft;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.querySelector('.conversation-query-edit-dialog[open] [data-icon="dialog-close"]')?.click();
      if (document.querySelector('[data-conversation-entry-context-menu="true"]')) input.click();
      originalFocus?.focus();
    }
  };
  window.__ataraxiaInteractionMeasurements = { capture, measureNavigation, measureConversationInput,
    finish: () => ({ samples, timings: [...timings], operations: [...operations] }),
    dispose: () => { restoreNavigation(); delete window.__ataraxiaInteractionMeasurements; } };
}

export function assessInteractionMeasurements(result) {
  const states = ['normal', 'running', 'approval', 'failed'];
  const scopes = ['project', 'session', 'conversation', 'input', 'settings', 'approval'];
  const actions = ['settings-open', 'settings-background', 'settings-display', 'settings-close', 'project-menu', 'session-menu'];
  return states.every((state) => scopes.every((scope) => {
    const entry = result?.samples?.[state]?.[scope];
    return Number.isSafeInteger(entry?.visible) && entry.visible >= 0 && Number.isSafeInteger(entry.enabled)
      && entry.enabled >= 0 && entry.enabled <= entry.visible;
  })) && ['project', 'session', 'input'].every(scope => result.samples.normal[scope].visible > 0)
    && result.samples.approval.approval.visible > 0
    && Array.isArray(result?.timings) && result.timings.length === actions.length && actions.every((id) => result.timings.filter((entry) => entry.id === id
    && entry.clicks === 1 && Number.isFinite(entry.elapsed_ms) && entry.elapsed_ms >= 0).length === 1)
    && Array.isArray(result.operations) && result.operations.length === Object.keys(INTERACTION_OPERATION_STEPS).length
    && Object.entries(INTERACTION_OPERATION_STEPS).every(([id, steps]) =>
      result.operations.filter((entry) => entry.id === id && JSON.stringify(entry.steps) === JSON.stringify(steps)
        && Number.isFinite(entry.elapsed_ms) && entry.elapsed_ms >= 0).length === 1);
}

// プロセス識別子は差分照合だけに使い、測定結果には含めない。
export function summarizeGuiResourceUsage(before, after, elapsedMs) {
  const valid = (entries) => Array.isArray(entries) && entries.length > 0
    && entries.every((entry) => Number.isSafeInteger(entry?.pid))
    && new Set(entries.map((entry) => entry.pid)).size === entries.length;
  if (!valid(before) || !valid(after) || !Number.isFinite(elapsedMs) || elapsedMs < 0) return null;
  const sum = (entries, read) => {
    const values = entries.map(read);
    return values.every((value) => Number.isFinite(value) && value >= 0)
      ? values.reduce((total, value) => total + value, 0) : null;
  };
  const memory = (entries) => sum(entries, (entry) => entry.memory?.workingSetSize);
  const beforeMemory = memory(before), afterMemory = memory(after);
  const previous = new Map(before.map((entry) => [entry.pid, entry.cpu?.cumulativeCPUUsage]));
  const sameProcesses = before.length === after.length && after.every((entry) => previous.has(entry.pid));
  const cpuDeltas = after.map((entry) => entry.cpu?.cumulativeCPUUsage - previous.get(entry.pid));
  return { elapsed_ms: Math.round(elapsedMs), before_processes: before.length, after_processes: after.length,
    before_working_set_kib: beforeMemory, after_working_set_kib: afterMemory,
    working_set_delta_kib: beforeMemory === null || afterMemory === null ? null : afterMemory - beforeMemory,
    cpu_seconds: sameProcesses && cpuDeltas.every((value) => Number.isFinite(value) && value >= 0)
      ? cpuDeltas.reduce((total, value) => total + value, 0) : null };
}

export function assessGuiResourceUsage(result) {
  const positiveInteger = (value) => Number.isSafeInteger(value) && value > 0;
  return Boolean(result && Number.isFinite(result.elapsed_ms) && result.elapsed_ms >= 0
    && positiveInteger(result.before_processes) && positiveInteger(result.after_processes)
    && positiveInteger(result.before_working_set_kib) && positiveInteger(result.after_working_set_kib)
    && result.working_set_delta_kib === result.after_working_set_kib - result.before_working_set_kib
    && (result.cpu_seconds === null || (Number.isFinite(result.cpu_seconds) && result.cpu_seconds >= 0)));
}
