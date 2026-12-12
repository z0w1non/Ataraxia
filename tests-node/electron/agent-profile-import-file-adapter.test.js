import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createAgentProfileImportFileAdapter } from '../../src/electron/agent-profile-import-file-adapter.js';

const paths = createNodePathAdapter();

function setup({ file = 'C:/fixtures/card.json', bytes = Buffer.from('{"name":"Card"}'), canceled = false, symbolic = false, plainBytes = false } = {}) {
  const dialogs = [];
  const fs = {
    async realpath(value) { return value; },
    async lstat() { return { isSymbolicLink: () => symbolic, isFile: () => true, size: bytes.length }; },
    async readFile() { return plainBytes ? Uint8Array.from(bytes) : Buffer.from(bytes); },
  };
  const adapter = createAgentProfileImportFileAdapter({ fs, paths, dialog: { async showOpenDialog(...args) { dialogs.push(args); return { canceled, filePaths: [file] }; } }, getMainWindow: () => ({ id: 'window' }) });
  return { adapter, dialogs };
}

test('reads selected SillyTavern JSON and PNG through bounded single-file dialogs', async () => {
  const card = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const json = setup();
  assert.equal((await json.adapter.selectSillyTavern()).jsonText, '{"name":"Card"}');
  assert.deepEqual(json.dialogs[0][1].properties, ['openFile']);
  const png = setup({ file: 'C:/fixtures/card.PNG', bytes: card });
  assert.deepEqual(await png.adapter.selectSillyTavern(), { pngBytes: card });
  const skills = setup({ file: 'C:/fixtures/skills.json', bytes: Buffer.from('[{"id":"a"}]') });
  assert.equal((await skills.adapter.selectOpenWebUiSkills()).jsonText, '[{"id":"a"}]');
});

test('accepts Web Uint8Array file bytes without Node Buffer assumptions', async () => {
  const bytes = new TextEncoder().encode('{"name":"Web bytes"}');
  const { adapter } = setup({ bytes, plainBytes: true });
  assert.equal((await adapter.selectSillyTavern()).jsonText, '{"name":"Web bytes"}');
});

test('honors picker cancellation, rejects unsupported files and symlinks', async () => {
  assert.equal(await setup({ canceled: true }).adapter.selectSillyTavern(), null);
  await assert.rejects(setup({ file: 'C:/fixtures/card.jpg' }).adapter.selectSillyTavern(), { code: 'AGENT_PROFILE_IMPORT_FORMAT_UNSUPPORTED' });
  await assert.rejects(setup({ symbolic: true }).adapter.selectOpenWebUiSkills(), { code: 'AGENT_PROFILE_IMPORT_PATH_UNSAFE' });
});
