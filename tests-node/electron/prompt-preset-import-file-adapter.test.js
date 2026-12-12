import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createPromptPresetImportFileAdapter } from '../../src/electron/prompt-preset-import-file-adapter.js';

test('SillyTavern JSONを4 MiB上限で読み、取消時は読み込まない', async () => {
  let selection = { canceled: false, filePaths: ['C:/imports/preset.json'] };
  const calls = [];
  const adapter = createPromptPresetImportFileAdapter({
    paths: createNodePathAdapter(),
    dialog: { async showOpenDialog(_window, options) { calls.push(options); return selection; } },
    fileSystem: { async readUtf8Text(filePath, limit) { calls.push([filePath, limit]); return '{"prompts":[],"prompt_order":[]}'; } },
    getMainWindow: () => ({}),
  });
  assert.deepEqual(await adapter.selectAndRead(), { content: '{"prompts":[],"prompt_order":[]}' });
  selection = { canceled: true, filePaths: [] };
  assert.equal(await adapter.selectAndRead(), null);
  assert.deepEqual(calls[1], ['C:/imports/preset.json', 4_194_304]);
  assert.deepEqual(calls[0].filters[0].extensions, ['json']);
  assert.equal(calls.length, 3);
});
