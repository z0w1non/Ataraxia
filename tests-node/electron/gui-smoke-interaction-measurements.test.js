import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { installInteractionMeasurements, assessInteractionMeasurements } from '../../src/electron/gui-smoke-interaction-measurements.js';

test('interaction evidence requires all states, scopes and measured actions', () => {
  const scopes = ['project', 'session', 'conversation', 'input', 'settings', 'approval'];
  const samples = Object.fromEntries(['normal', 'running', 'approval', 'failed'].map((state) =>
    [state, Object.fromEntries(scopes.map((scope) => [scope, { visible: 2, enabled: 1 }]))]));
  const timings = ['settings-open', 'settings-background', 'settings-display', 'settings-close', 'project-menu', 'session-menu']
    .map((id) => ({ id, clicks: 1, elapsed_ms: 0.5 }));
  assert.equal(assessInteractionMeasurements({ samples, timings }), true);
  assert.equal(assessInteractionMeasurements({ samples: { ...samples, approval: {} }, timings }), false);
  assert.equal(assessInteractionMeasurements({ samples, timings: timings.slice(1) }), false);
  assert.equal(assessInteractionMeasurements({ samples, timings: [...timings, timings[0]] }), false);
  samples.normal.session.visible = 0;
  samples.normal.session.enabled = 0;
  assert.equal(assessInteractionMeasurements({ samples, timings }), false);
  samples.normal.session.visible = 2;
  samples.normal.session.enabled = 1;
  samples.failed.input.enabled = 3;
  assert.equal(assessInteractionMeasurements({ samples, timings }), false);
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
  assert.throws(() => context.window.__ataraxiaInteractionMeasurements.capture('normal'));
  context.window.__ataraxiaInteractionMeasurements.dispose();
  assert.equal(context.window.__ataraxiaInteractionMeasurements, undefined);
});

test('navigation timings wait for rendered frames after each DOM change', async () => {
  let frames = 0;
  const panel = { hidden: true }, menus = {}, buttons = {};
  const visible = { checkVisibility: () => true, getClientRects: () => [{}] };
  const button = (click, attributes = {}) => ({ ...visible, click,
    getAttribute: name => attributes[name] ?? null });
  const background = button(() => { background.selected = 'true'; });
  const display = button(() => { display.selected = 'true'; });
  background.getAttribute = () => background.selected;
  display.getAttribute = () => display.selected;
  buttons['#settings-panel'] = panel;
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
  assert.equal(frames, 12);
  assert.equal(probe.finish().timings.length, 6);
  assert.ok(probe.finish().timings.every(entry => entry.elapsed_ms >= 32));
  assert.equal(panel.hidden, true);
  assert.equal(menus.project.open, false);
  assert.equal(menus.session.open, false);
});
