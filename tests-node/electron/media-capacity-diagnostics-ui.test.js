import test from 'node:test';
import assert from 'node:assert/strict';
import { connectMediaCapacityDiagnostics } from '../../src/electron/media-capacity-diagnostics-ui.js';

const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture(read, getIdentity = () => null) {
  const button = new EventTarget();
  button.disabled = false;
  const list = { children: [], replaceChildren(...children) { this.children = children; } };
  const document = { createElement: tag => ({ tag, textContent: '' }) };
  const { refresh, dispose } = connectMediaCapacityDiagnostics({ button, list, document, read, getIdentity,
    format: (key, ...args) => [key, ...args].join('|'), formatBytes: value => `${value} bytes` });
  button.addEventListener('click', () => { void refresh(); });
  return { button, list, dispose, click: () => button.dispatchEvent(new Event('click')) };
}

test('capacity check displays individual GPU and storage observations as text', async () => {
  const identity = { projectName: 'Project', sessionId: 'session-test' };
  let received;
  const ui = fixture(async value => {
    received = value;
    return { ram: { free_bytes: 5, total_bytes: 10 },
      gpus: [{ name: '<GPU>', free_bytes: null, total_bytes: 8 }],
      storage: [{ kind: 'destination', free_bytes: 12 }, { kind: 'temporary', free_bytes: 15 }] };
  }, () => identity);
  ui.click();
  assert.equal(ui.button.disabled, true);
  await tick();
  assert.deepEqual(received, identity);
  assert.deepEqual(ui.list.children.map(item => item.textContent), [
    'gui_capacity_ram|5 bytes|10 bytes', 'gui_capacity_gpu|<GPU>|gui_capacity_unknown|8 bytes',
    'gui_capacity_destination|12 bytes', 'gui_capacity_temporary|15 bytes', 'gui_capacity_gpu_memory_unknown'
  ]);
  assert.equal(ui.button.disabled, false);
  ui.dispose();
});

test('capacity diagnostics displays the reported vendor without duplicating it', async () => {
  const ui = fixture(async () => ({ gpus: [
    { name: 'RTX 4090', vendor: 'nvidia', free_bytes: 1, total_bytes: 2 },
    { name: 'Intel Graphics', vendor: 'intel', free_bytes: 1, total_bytes: 2 },
    { name: 'Other', vendor: 'unknown', free_bytes: 1, total_bytes: 2 }
  ], storage: [] }));
  ui.click();
  await tick();
  const lines = ui.list.children.map(item => item.textContent);
  assert.ok(lines.includes('gui_capacity_gpu|RTX 4090 (NVIDIA)|1 bytes|2 bytes'));
  assert.ok(lines.includes('gui_capacity_gpu|Intel Graphics|1 bytes|2 bytes'));
  assert.ok(lines.includes('gui_capacity_gpu|Other|1 bytes|2 bytes'));
});

test('a changed session discards pending results and disposal removes the listener', async () => {
  let identity = { sessionId: 'first' }, finish, calls = 0;
  const ui = fixture(() => { calls++; return new Promise(resolve => { finish = resolve; }); }, () => identity);
  ui.click();
  identity = { sessionId: 'second' };
  finish({ gpus: [], storage: [] });
  await tick();
  assert.equal(ui.list.children[0].textContent, 'gui_capacity_changed');
  ui.dispose();
  ui.click();
  assert.equal(calls, 1);
});

test('failed observation does not expose exception details and permits retry', async () => {
  const ui = fixture(async () => { throw new Error('private path'); });
  ui.click();
  await tick();
  assert.equal(ui.list.children[0].textContent, 'gui_capacity_failed');
  assert.equal(ui.button.disabled, false);
  ui.dispose();
});
