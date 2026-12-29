import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { installInteractionMeasurements, assessInteractionMeasurements, summarizeGuiResourceUsage, assessGuiResourceUsage, INTERACTION_OPERATION_STEPS } from '../../src/electron/gui-smoke-interaction-measurements.js';

test('GUI資源差分は同じプロセスだけを比較し、欠測と識別子を混同しない', () => {
  const metric = (pid, workingSetSize, cumulativeCPUUsage) => ({ pid, memory: { workingSetSize }, cpu: { cumulativeCPUUsage } });
  const before = [metric(1, 100, 2), metric(2, 200, 3)];
  assert.deepEqual(summarizeGuiResourceUsage(before, [metric(2, 210, 4), metric(1, 120, 2.5)], 100), {
    elapsed_ms: 100, before_processes: 2, after_processes: 2, before_working_set_kib: 300,
    after_working_set_kib: 330, working_set_delta_kib: 30, cpu_seconds: 1.5,
  });
  const changed = summarizeGuiResourceUsage(before, [metric(3, undefined, 1)], 10);
  assert.equal(changed.working_set_delta_kib, null);
  assert.equal(changed.cpu_seconds, null);
  assert.equal(assessGuiResourceUsage(changed), false);
  assert.equal(assessGuiResourceUsage(summarizeGuiResourceUsage(before, before, 10)), true);
  assert.equal(summarizeGuiResourceUsage([], before, 10), null);
});

test('interaction evidence requires all states, scopes and measured actions', () => {
  const scopes = ['project', 'session', 'conversation', 'input', 'settings', 'approval'];
  const samples = Object.fromEntries(['normal', 'running', 'approval', 'failed'].map((state) =>
    [state, Object.fromEntries(scopes.map((scope) => [scope, { visible: 2, enabled: 1 }]))]));
  const timings = ['settings-open', 'settings-background', 'settings-display', 'settings-close', 'project-menu', 'session-menu']
    .map((id) => ({ id, clicks: 1, elapsed_ms: 0.5 }));
  const operations = Object.entries(INTERACTION_OPERATION_STEPS).map(([id, steps]) => ({ id, steps, elapsed_ms: 1 }));
  assert.equal(assessInteractionMeasurements({ samples, timings, operations }), true);
  assert.equal(assessInteractionMeasurements({ samples, timings: [...timings, timings[0]], operations }), false);
  assert.equal(assessInteractionMeasurements({ samples: { ...samples, approval: {} }, timings, operations }), false);
  assert.equal(assessInteractionMeasurements({ samples, timings: timings.slice(1), operations }), false);
  assert.equal(assessInteractionMeasurements({ samples, timings, operations: operations.slice(1) }), false);
  assert.equal(assessInteractionMeasurements({ samples, timings, operations: operations.map((entry) => ({ ...entry, steps: [] })) }), false);
  samples.normal.session.visible = 0;
  samples.normal.session.enabled = 0;
  assert.equal(assessInteractionMeasurements({ samples, timings, operations }), false);
  samples.normal.session.visible = 2;
  samples.normal.session.enabled = 1;
  samples.failed.input.enabled = 3;
  assert.equal(assessInteractionMeasurements({ samples, timings, operations }), false);
});

test('renderer probe counts visible and enabled controls without retaining text', () => {
  const control = (shown, disabled) => ({ disabled, checkVisibility: () => shown, getClientRects: () => shown ? [{}] : [] });
  const root = { ...control(true, false), matches: () => true,
    querySelectorAll: () => [control(true, false), control(true, true), control(false, false)] };
  const context = { window: {}, document: { querySelectorAll: () => [root] } };
  runInNewContext(`(${installInteractionMeasurements.toString()})()`, context);
  const result = context.window.__ataraxiaInteractionMeasurements.capture('normal');
  assert.equal(result.project.visible, 3);
  assert.equal(result.project.enabled, 2);
  assert.throws(() => context.window.__ataraxiaInteractionMeasurements.capture('unknown'));
  context.window.__ataraxiaInteractionMeasurements.dispose();
  assert.equal(context.window.__ataraxiaInteractionMeasurements, undefined);
});

test('navigation timings wait for rendered frames after each DOM change', async () => {
  let frames = 0;
  const panel = { hidden: true }, menus = {}, buttons = {};
  const workspace = { dataset: { sidebarOpen: 'false' } };
  const visible = { checkVisibility: () => true, getClientRects: () => [{}] };
  const button = (click, attributes = {}) => ({ ...visible, click,
    getAttribute: name => attributes[name] ?? null });
  const background = button(() => { background.selected = 'true'; });
  const display = button(() => { display.selected = 'true'; });
  background.getAttribute = () => background.selected;
  display.getAttribute = () => display.selected;
  buttons['#settings-panel'] = panel;
  buttons['#secondary-view'] = workspace;
  buttons['#workspace-project-toggle'] = button(() => { workspace.dataset.sidebarOpen = 'true'; });
  buttons['#workspace-project-close'] = button(() => { workspace.dataset.sidebarOpen = 'false'; });
  buttons['#settings-view-toggle'] = button(() => { panel.hidden = false; });
  buttons['#settings-close'] = button(() => { panel.hidden = true; });
  buttons['#settings-tab-background'] = background;
  buttons['#settings-tab-display'] = display;
  for (const scope of ['project', 'session']) {
    const menu = { ...visible, open: false, matches() { return this.open; }, hidePopover() { this.open = false; } };
    menus[scope] = menu;
    buttons[`[data-${scope}-actions-trigger]`] = button(() => { menu.open = true; }, { popovertarget: scope });
    buttons[`[data-${scope}-actions-trigger]`].parentElement = visible;
  }
  const context = { window: {}, document: { querySelector: key => buttons[key],
    querySelectorAll: key => [buttons[key]], getElementById: key => menus[key] },
  performance: { now: () => frames * 16 }, setTimeout, clearTimeout, cancelAnimationFrame() {},
  requestAnimationFrame: callback => { queueMicrotask(() => { frames++; callback(); }); return frames + 1; } };
  runInNewContext(`(${installInteractionMeasurements.toString()})()`, context);
  const probe = context.window.__ataraxiaInteractionMeasurements;
  await probe.measureNavigation();
  assert.equal(frames, 14);
  assert.equal(probe.finish().timings.length, 6);
  assert.ok(probe.finish().timings.every(entry => entry.elapsed_ms >= 32));
  assert.equal(panel.hidden, true);
  assert.equal(menus.project.open, false);
  assert.equal(menus.session.open, false);
  assert.equal(workspace.dataset.sidebarOpen, 'true');
  probe.dispose();
  assert.equal(workspace.dataset.sidebarOpen, 'false');
});

test('conversation and draft measurements use reversible DOM actions and record their steps', async () => {
  let frames = 0, menuOpen = false, dialogOpen = false, submitted = false;
  const actions = [];
  const visible = { checkVisibility: () => true, getClientRects: () => [{}] };
  const document = { activeElement: null };
  const input = { ...visible, value: '', focus() { document.activeElement = this; },
    click() { actions.push('focus'); }, dispatchEvent(event) { actions.push(event.type); } };
  const edit = { click() { actions.push('edit'); menuOpen = false; dialogOpen = true; } };
  const menu = { ...visible, querySelector: () => edit };
  const query = { ...visible, dataset: { tokenCountBody: 'Synthetic request' },
    dispatchEvent(event) { actions.push(event.type); menuOpen = true; },
    querySelector: () => menuOpen ? menu : null };
  const cancel = { click() { actions.push('cancel'); dialogOpen = false; } };
  const dialog = { ...visible, querySelector: selector => selector === 'textarea' ? { value: 'Synthetic request' } : cancel };
  Object.assign(document, {
    querySelectorAll: () => [query],
    querySelector: (selector) => {
      if (selector === '#conversation-request') return input;
      if (selector === '#conversation-submit') return { disabled: !input.value };
      if (selector === '.conversation-query-edit-dialog[open]') return dialogOpen ? dialog : null;
      if (selector.includes('dialog[open]')) return dialogOpen && selector.includes('[data-icon') ? cancel : null;
      if (selector.includes('context-menu')) return menuOpen ? menu : null;
      return null;
    },
  });
  class SyntheticEvent { constructor(type) { this.type = type; } }
  const context = { window: {}, document, Event: SyntheticEvent, MouseEvent: SyntheticEvent,
    performance: { now: () => frames * 16 }, setTimeout, clearTimeout, cancelAnimationFrame() {},
    requestAnimationFrame: callback => { queueMicrotask(() => { frames++; callback(); }); return frames + 1; } };
  runInNewContext(`(${installInteractionMeasurements.toString()})()`, context);
  const probe = context.window.__ataraxiaInteractionMeasurements;
  await probe.measureConversationInput('Synthetic request');
  const operations = JSON.parse(JSON.stringify(probe.finish().operations));
  assert.deepEqual(operations.map(({ id, steps }) => ({ id, steps })),
    Object.entries(INTERACTION_OPERATION_STEPS).map(([id, steps]) => ({ id, steps })));
  assert.deepEqual(actions, ['focus', 'input', 'input', 'contextmenu', 'edit', 'cancel']);
  assert.equal(input.value, '');
  assert.equal(menuOpen || dialogOpen || submitted, false);
  input.value = 'existing draft';
  await probe.measureConversationInput('Synthetic request');
  assert.equal(input.value, 'existing draft');
  await assert.rejects(probe.measureConversationInput('Different request'), /fixture is not ready/);
  assert.equal(input.value, 'existing draft');
});
