import test from 'node:test';
import assert from 'node:assert/strict';
import { createWindowsAccessibilityCommand, probeWindowsAccessibility } from '../windows-accessibility-probe.js';
import { inspectWindowsAccessibility, assessWindowsAccessibility } from '../../src/electron/gui-smoke-windows-accessibility.js';

const expected = [{ id: 'settings-search', role: 'Edit', name: '設定を検索' }];
const handle = Buffer.from([1, 0, 0, 0]);

test('設定ボタンは公開された操作パターンの結果を要求する', async () => {
  const buttons = [{ id: 'settings-view-toggle', role: 'Button', name: '設定を開く' }];
  const script = Buffer.from(createWindowsAccessibilityCommand(handle, 123, buttons).at(-1), 'base64').toString('utf16le');
  for (const pattern of ['InvokePattern', 'TogglePattern', 'ExpandCollapsePattern']) assert.ok(script.includes(pattern));
  const result = { count: 1, named: 1, buttons: 1, edits: 0, matched: ['settings-view-toggle'],
    readiness: [{ id: 'settings-view-toggle', enabled: true, focusable: true, operation: true, offscreen: false }] };
  const run = (navigation) => probeWindowsAccessibility(handle, 123, buttons, async () => ({
    stdout: JSON.stringify({ ...result, navigation }),
  }));
  await assert.rejects(run(null), /不正/u);
  await assert.rejects(run({ id: 'settings-view-toggle', pattern: 'unknown', invoked: true }), /不正/u);
  for (const pattern of ['invoke', 'toggle', 'expand']) {
    assert.equal((await run({ id: 'settings-view-toggle', pattern, invoked: true })).navigation.pattern, pattern);
  }
});

test('Windows操作要素の照合指定を検証し名前を安全に渡す', () => {
  const args = createWindowsAccessibilityCommand(handle, 123, expected);
  const script = Buffer.from(args.at(-1), 'base64').toString('utf16le');
  assert.match(script, /GetWindowThreadProcessId/u);
  assert.equal(script.includes('設定を検索'), false);
  assert.throws(() => createWindowsAccessibilityCommand(Buffer.alloc(4), 123, expected), TypeError);
  assert.throws(() => createWindowsAccessibilityCommand(handle, 0, expected), TypeError);
  assert.throws(() => createWindowsAccessibilityCommand(handle, 123, [{ ...expected[0], role: 'Button' }]), TypeError);
});

test('Windows操作要素の照会は失敗と不正な結果を伝播する', async () => {
  await assert.rejects(probeWindowsAccessibility(handle, 123, expected, async () => {
    throw new Error('probe failed');
  }), /probe failed/u);
  await assert.rejects(probeWindowsAccessibility(handle, 123, expected, async () => ({
    stdout: '{"count":0,"named":1,"buttons":0,"edits":1,"matched":[]}',
  })), /不正/u);
  const readiness = [{ id: 'settings-search', enabled: true, focusable: true, operation: true, offscreen: false }];
  await assert.rejects(probeWindowsAccessibility(handle, 123, expected, async () => ({
    stdout: JSON.stringify({ count: 1, named: 1, buttons: 0, edits: 1, matched: ['settings-search'],
      readiness: [{ ...readiness[0], focusable: false }] }),
  })), /不正/u);
  const result = await probeWindowsAccessibility(handle, 123, expected, async () => ({
    stdout: JSON.stringify({ count: 1, named: 1, buttons: 0, edits: 1, matched: ['settings-search'], readiness,
      action: { id: 'settings-search', pattern: 'value', changed: true, restored: true } }),
  }));
  assert.deepEqual(result.matched, ['settings-search']);
  await assert.rejects(inspectWindowsAccessibility({}, {}, ['unknown']), TypeError);
});

test('Windows操作要素の判定は画面ごとの名前と種類の照合を要求する', () => {
  const mainView = { count: 2, named: 2, buttons: 1, edits: 1, matched: ['settings-view-toggle', 'conversation-request'],
    navigation: { id: 'settings-view-toggle', opened: true, restored: true } };
  const settingsView = { count: 1, named: 1, buttons: 0, edits: 1, matched: ['settings-search'],
    action: { id: 'settings-search', changed: true, restored: true, searched: true, cleared: true } };
  assert.equal(assessWindowsAccessibility({ mainView, settingsView }), true);
  assert.equal(assessWindowsAccessibility({ mainView: { ...mainView, matched: [] }, settingsView }), false);
  assert.equal(assessWindowsAccessibility({ mainView: { ...mainView, navigation: null }, settingsView }), false);
  assert.equal(assessWindowsAccessibility({ mainView, settingsView: { ...settingsView, action: null } }), false);
  assert.equal(assessWindowsAccessibility({ mainView, settingsView: { ...settingsView,
    action: { ...settingsView.action, searched: false } } }), false);
  assert.equal(assessWindowsAccessibility({ mainView, settingsView: { ...settingsView, edits: 0 } }), false);
  assert.equal(assessWindowsAccessibility({}), false);
});

test('設定検索のUI Automation操作は値の変更と復元の両方を要求する', async () => {
  const result = { count: 1, named: 1, buttons: 0, edits: 1, matched: ['settings-search'],
    readiness: [{ id: 'settings-search', enabled: true, focusable: true, operation: true, offscreen: false }] };
  const run = (action) => probeWindowsAccessibility(handle, 123, expected, async () => ({
    stdout: JSON.stringify({ ...result, action }),
  }));
  await assert.rejects(run(null), /不正/u);
  await assert.rejects(run({ id: 'settings-search', pattern: 'value', changed: true }), /不正/u);
  await assert.rejects(run({ id: 'settings-search', pattern: 'value', changed: false, restored: true }),
    /UIA_SEARCH_STATE changed=false restored=true/u);
  await assert.rejects(run({ id: 'settings-search', pattern: 'value', changed: true, restored: false }),
    /UIA_SEARCH_STATE changed=true restored=false/u);
  assert.equal((await run({ id: 'settings-search', pattern: 'value', changed: true, restored: true })).action.changed, true);
});
