import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectGuiForcedColors, assessGuiForcedColors } from '../../src/electron/gui-smoke-forced-colors.js';

function createProbe({ fail = false, attached = false } = {}) {
  const commands = [];
  const session = {
    isAttached: () => attached,
    attach() { attached = true; commands.push('attach'); },
    detach() { attached = false; commands.push('detach'); },
    async sendCommand(name, params) { commands.push([name, params]); },
  };
  const webContents = {
    debugger: session,
    async executeJavaScript() {
      if (fail) throw new Error('probe failed');
      return { active: true };
    },
  };
  return { commands, webContents };
}

test('強制色の再現を終了時と失敗時に解除する', async () => {
  for (const fail of [false, true]) {
    const { commands, webContents } = createProbe({ fail });
    if (fail) await assert.rejects(inspectGuiForcedColors(webContents), /probe failed/u);
    else assert.deepEqual(await inspectGuiForcedColors(webContents), { active: true });
    assert.deepEqual(commands, [
      'attach',
      ['Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] }],
      ['Emulation.setEmulatedMedia', { features: [] }],
      'detach',
    ]);
  }
  const { commands, webContents } = createProbe({ attached: true });
  await assert.rejects(inspectGuiForcedColors(webContents), /未接続/u);
  assert.deepEqual(commands, []);
});

test('強制色の表示判定は両画面の可視性と自動調整を要求する', () => {
  const sample = { visible: true, foreground: 'rgb(0, 0, 0)', background: 'rgb(255, 255, 255)', adjust: 'auto' };
  const result = { active: true, main: sample, settings: sample };
  assert.equal(assessGuiForcedColors(result), true);
  for (const changed of [{ active: false }, { main: null }, { settings: { ...sample, adjust: 'none' } },
    { settings: { ...sample, visible: false } }]) {
    assert.equal(assessGuiForcedColors({ ...result, ...changed }), false);
  }
});
