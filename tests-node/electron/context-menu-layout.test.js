import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { assessContextMenuLayout, assessContextMenuLayoutSamples } from '../../src/electron/gui-smoke-context-menu-layout.js';
import { connectSessionSelectionMenu } from '../../src/electron/session-selection-menu.js';

test('選択メニューは読込成功と有効な選択を確認してから保存し失敗時は再読込できる', async () => {
  const details = new EventTarget(), select = new EventTarget(), saveButton = new EventTarget();
  select.options = []; select.value = '';
  select.replaceChildren = () => { select.options = []; select.value = ''; };
  let resolveLoad, loads = 0, saves = 0, failures = 0;
  const load = () => { loads++; return new Promise((resolve, reject) => { resolveLoad = { resolve, reject }; }); };
  connectSessionSelectionMenu({ details, select, saveButton, load, save: async () => { saves++; },
    onLoadError: () => { failures++; } });
  const toggle = () => { const event = new Event('toggle'); event.newState = 'open'; details.dispatchEvent(event); };
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  assert.equal(saveButton.disabled, true);
  toggle(); toggle(); assert.equal(loads, 1);
  resolveLoad.reject(new Error('load failed')); await settle();
  assert.equal(failures, 1); assert.equal(saveButton.disabled, true);
  saveButton.dispatchEvent(new Event('click')); await settle(); assert.equal(saves, 0);
  toggle(); select.options = [{ value: 'valid' }]; select.value = 'valid'; resolveLoad.resolve(); await settle();
  assert.equal(saveButton.disabled, false);
  select.value = 'invalid'; select.dispatchEvent(new Event('change')); assert.equal(saveButton.disabled, true);
  select.value = 'valid'; select.dispatchEvent(new Event('change')); saveButton.dispatchEvent(new Event('click'));
  await settle(); assert.equal(saves, 1); assert.equal(saveButton.disabled, false);
});

test('選択保存中の重複操作を拒否し失敗後に再試行できる', async () => {
  const details = new EventTarget(), select = new EventTarget(), saveButton = new EventTarget();
  select.options = [{ value: 'chosen' }]; select.value = 'chosen';
  let rejectSave, calls = 0, errors = 0;
  connectSessionSelectionMenu({ details, select, saveButton, load: async () => {},
    save: () => { calls++; return new Promise((_, reject) => { rejectSave = reject; }); },
    onSaveError: () => { errors++; } });
  const open = new Event('toggle'); open.newState = 'open'; details.dispatchEvent(open);
  await new Promise((resolve) => setImmediate(resolve));
  saveButton.dispatchEvent(new Event('click')); saveButton.dispatchEvent(new Event('click'));
  assert.equal(calls, 1); assert.equal(saveButton.disabled, true);
  rejectSave(new Error('save failed')); await new Promise((resolve) => setImmediate(resolve));
  assert.equal(errors, 1); assert.equal(saveButton.disabled, false);
});

const cornerCases = ['project-top-left', 'project-top-right', 'project-bottom-left', 'project-bottom-right',
  'session-top-left', 'session-top-right', 'session-bottom-left', 'session-bottom-right'];

test('メニュー配置の倍率切替は描画時間の固定待機を使わず表示領域の成立を確認する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const start = main.indexOf('async function collectContextMenuLayoutSamples(');
  const end = main.indexOf('function inspectSmokeConversationExportEvidence(', start);
  assert.ok(start >= 0 && end > start);
  const section = main.slice(start, end);
  assert.match(section, /await waitForGuiSmokeViewport\(mainWindow/u);
  assert.doesNotMatch(section, /setTimeout|requestAnimationFrame/u);
});

test('メニュー配置は両端と全サブメニューの表示を要求する', () => {
  const textLayout = { textCount: 1, overlaps: [], controlOverlaps: [] };
  const sample = () => ({ restored: true, cases: cornerCases
    .map((id) => ({ id, contained: true, cornerAligned: true, opened: true, textLayout })), submenus: ['export', 'agent-profile', 'model-parameter-preset']
    .map((id) => ({ id, contained: true, opened: true, closed: true, ready: true, anchored: true, selectionGuard: true, textLayout })) });
  assert.equal(assessContextMenuLayout(sample()), true);
  const missing = sample(); missing.submenus.pop(); assert.equal(assessContextMenuLayout(missing), false);
  const missingCorner = sample(); missingCorner.cases.pop(); assert.equal(assessContextMenuLayout(missingCorner), false);
  const misplaced = sample(); misplaced.cases[0].cornerAligned = false; assert.equal(assessContextMenuLayout(misplaced), false);
  const outside = sample(); outside.cases[1].contained = false; assert.equal(assessContextMenuLayout(outside), false);
  const detached = sample(); detached.submenus[0].anchored = false; assert.equal(assessContextMenuLayout(detached), false);
  const unclosed = sample(); unclosed.submenus[0].closed = false; assert.equal(assessContextMenuLayout(unclosed), false);
  const loading = sample(); loading.submenus[1].ready = false; assert.equal(assessContextMenuLayout(loading), false);
  const unsafe = sample(); unsafe.submenus[1].selectionGuard = false; assert.equal(assessContextMenuLayout(unsafe), false);
  const overlap = sample(); overlap.submenus[0].textLayout = { ...textLayout, overlaps: [['a', 'b']] };
  assert.equal(assessContextMenuLayout(overlap), false);
  assert.equal(assessContextMenuLayout({ ...sample(), restored: false }), false);
});

test('メニュー配置は通常と拡大の両方を一度ずつ検証する', () => {
  const layout = { restored: true, cases: cornerCases
    .map((id) => ({ id, opened: true, contained: true, cornerAligned: true, textLayout: { textCount: 1, overlaps: [], controlOverlaps: [] } })),
  submenus: ['export', 'agent-profile', 'model-parameter-preset'].map((id) => ({ id, opened: true, closed: true, ready: true, contained: true,
    anchored: true, selectionGuard: true, textLayout: { textCount: 1, overlaps: [], controlOverlaps: [] } })) };
  const samples = [1, 2].map((zoom) => ({ ...layout, zoom }));
  assert.equal(assessContextMenuLayoutSamples(samples), true);
  assert.equal(assessContextMenuLayoutSamples(samples.slice(0, 1)), false);
  assert.equal(assessContextMenuLayoutSamples([samples[0], samples[0]]), false);
  assert.equal(assessContextMenuLayoutSamples([samples[0], { ...samples[1], restored: false }]), false);
});
