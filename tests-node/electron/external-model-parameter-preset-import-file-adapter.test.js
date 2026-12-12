import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createExternalModelParameterPresetImportFileAdapter } from '../../src/electron/external-model-parameter-preset-import-file-adapter.js';

test('選択したJSONを4 MiB上限でUTF-8読込し、取消時は読込を行わない', async () => {
  let selection = { canceled: false, filePaths: ['C:/imports/models.json'] };
  const calls = [];
  const adapter = createExternalModelParameterPresetImportFileAdapter({
    paths: createNodePathAdapter(),
    dialog: { async showOpenDialog(_window, options) { calls.push(options); return selection; } },
    fileSystem: { async readUtf8Text(filePath, maximumBytes) { calls.push([filePath, maximumBytes]); return '[]'; } },
    getMainWindow: () => ({}),
  });
  assert.deepEqual(await adapter.selectAndRead(), { content: '[]' });
  selection = { canceled: true, filePaths: [] };
  assert.equal(await adapter.selectAndRead(), null);
  assert.deepEqual(calls[1], ['C:/imports/models.json', 4_194_304]);
  assert.deepEqual(calls[0].filters[0].extensions, ['json']);
  assert.equal(calls.length, 3);
});

test('JSON以外の拡張子はファイル読込前に拒否する', async () => {
  let read = false;
  const adapter = createExternalModelParameterPresetImportFileAdapter({
    paths: createNodePathAdapter(),
    dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['C:/imports/models.txt'] }; } },
    fileSystem: { async readUtf8Text() { read = true; return ''; } }, getMainWindow: () => ({}),
  });
  await assert.rejects(adapter.selectAndRead(), { code: 'MODEL_PRESET_IMPORT_FORMAT_UNSUPPORTED' });
  assert.equal(read, false);
});
