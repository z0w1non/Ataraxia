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
  const measureClick = async (id, target, ready) => {
    if (timings.some((entry) => entry.id === id)) throw new Error('Interaction was already measured: ' + id);
    if (!target || !target.checkVisibility({ checkVisibilityCSS: true }) || target.disabled) {
      throw new Error('Interaction target is unavailable: ' + id);
    }
    const started = performance.now();
    target.click();
    // Wait for the DOM state and a subsequent frame so layout can be presented.
    const deadline = started + 3000;
    do {
      await nextFrame();
      if (ready()) break;
    } while (performance.now() < deadline);
    if (!ready()) throw new Error('Interaction did not reach its DOM state: ' + id);
    await nextFrame();
    if (!ready()) throw new Error('Interaction did not reach its DOM state: ' + id);
    timings.push({ id, clicks: 1, elapsed_ms: performance.now() - started });
  };
  const measureNavigation = async () => {
    const toggle = document.querySelector('#settings-view-toggle');
    const panel = document.querySelector('#settings-panel');
    if (!panel?.hidden) throw new Error('Settings must initially be closed.');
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
  window.__ataraxiaInteractionMeasurements = { capture, measureNavigation,
    finish: () => ({ samples, timings: [...timings] }),
    dispose: () => { delete window.__ataraxiaInteractionMeasurements; } };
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
    && Array.isArray(result?.timings) && result.timings.length === actions.length
    && actions.every((id) => result.timings.filter((entry) => entry.id === id
    && entry.clicks === 1 && Number.isFinite(entry.elapsed_ms) && entry.elapsed_ms >= 0).length === 1);
}
