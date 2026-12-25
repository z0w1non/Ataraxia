import test from 'node:test';
import assert from 'node:assert/strict';
import { createLibraryJsonExport } from '../../src/application/library-json-export.js';

test('library export selects a destination and writes a scoped portable snapshot only after selection', async () => {
  const calls = [];
  const exportLibrary = createLibraryJsonExport({ selectDestination: async input => {
    calls.push(input); return { path: 'synthetic.json', fileName: 'synthetic.json' };
  }, write: async (...args) => calls.push(args) });
  const result = await exportLibrary({ category: 'quick', project: 'Synthetic', entries: [{ id: 'one' }] });
  assert.deepEqual(result, { status: 'saved', fileName: 'synthetic.json' });
  assert.equal(calls[0].fileName, 'quick-requests.json');
  assert.deepEqual(JSON.parse(calls[1][1]), { format: 'ataraxia-library', version: 1, category: 'quick',
    scope: { kind: 'project', name: 'Synthetic' }, entries: [{ id: 'one' }] });
});

test('invalid and cancelled exports have no write side effects', async () => {
  let selections = 0, writes = 0;
  const exportLibrary = createLibraryJsonExport({ selectDestination: () => { selections++; return null; }, write: () => writes++ });
  await assert.rejects(exportLibrary({ category: '../bad', entries: [] }));
  await assert.rejects(exportLibrary({ category: 'quick', entries: [] }));
  await assert.rejects(exportLibrary({ category: 'memory', entries: ['x'.repeat(2097152)] }));
  assert.equal(selections, 0);
  assert.deepEqual(await exportLibrary({ category: 'memory', entries: [] }), { status: 'cancelled' });
  assert.equal(selections, 1); assert.equal(writes, 0);
});

test('parallel exports cannot open overlapping save dialogs', async () => {
  let finish;
  const exportLibrary = createLibraryJsonExport({ selectDestination: () => new Promise(resolve => { finish = resolve; }),
    write: () => { throw new Error('unexpected write'); } });
  const first = exportLibrary({ category: 'memory', entries: [] });
  await assert.rejects(exportLibrary({ category: 'memory', entries: [] }), /already in progress/u);
  finish(null);
  assert.deepEqual(await first, { status: 'cancelled' });
});

