import test from 'node:test';
import assert from 'node:assert/strict';
import { registerMediaCapacityDiagnosticsIpc } from '../../src/electron/media-capacity-diagnostics-ipc.js';

test('capacity diagnostics observe only application paths from the trusted main frame', async () => {
  let handler, removed, count = 0;
  const window = { webContents: { id: 3, getURL: () => 'file:///app/index.html' } };
  const dispose = registerMediaCapacityDiagnosticsIpc({
    ipcMain: { handle(channel, fn) { assert.equal(channel, 'ataraxia:diagnostics:media-capacity'); handler = fn; },
      removeHandler(channel) { removed = channel; } },
    getMainWindow: () => window, getPaths: () => ({ destination: 'models', temporary: 'temp' }),
    observe: async paths => ({ paths, count: ++count }),
    observeSession: async (identity, paths) => ({ identity, paths }),
  });
  const event = { sender: { id: 3 }, senderFrame: { parent: null, url: 'file:///app/index.html' } };
  await assert.rejects(handler({ ...event, sender: { id: 4 } }), { code: 'IPC_UNTRUSTED_SENDER' });
  await assert.rejects(handler({ ...event, senderFrame: { ...event.senderFrame, parent: {} } }), { code: 'IPC_UNTRUSTED_SENDER' });
  await assert.rejects(handler(event, { destination: 'other' }), TypeError);
  await assert.rejects(handler(event, { projectName: 'p', sessionId: 's', destination: 'other' }), TypeError);
  assert.equal(count, 0);
  assert.deepEqual(await handler(event, { projectName: 'p', sessionId: 's' }), {
    identity: { projectName: 'p', sessionId: 's' }, paths: { destination: 'models', temporary: 'temp' },
  });
  assert.deepEqual(await handler(event), { paths: { destination: 'models', temporary: 'temp' }, count: 1 });
  assert.equal((await handler(event)).count, 2);
  dispose();
  assert.equal(removed, 'ataraxia:diagnostics:media-capacity');
});
