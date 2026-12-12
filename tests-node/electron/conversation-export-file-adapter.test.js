import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createConversationExportFileAdapter } from '../../src/electron/conversation-export-file-adapter.js';
import { readFile } from 'node:fs/promises';

const paths = createNodePathAdapter();

test('保存先を検証して既存ファイルの上書き確認を要求する', async () => {
  const calls = [];
  const adapter = createConversationExportFileAdapter({
    paths,
    dialog: {
      async showSaveDialog(_window, options) { calls.push(['save-dialog', options.filters]); return { canceled: false, filePath: 'C:/exports/chat.json' }; },
      async showMessageBox(_window, options) { calls.push(['confirm', options.buttons, options.defaultId]); return { response: 1 }; },
    },
      fileSystem: { async inspectPath(path) { return String(path).endsWith('exports') || String(path).endsWith(':\\') ? { isDirectory: true } : { isFile: true }; }, async writeBytesAtomically() {} },
    getMainWindow: () => ({}),
  });
  assert.equal(await adapter.selectDestination({ session: { title: 'chat' }, format: 'json', fileName: 'chat.json' }), null);
  assert.deepEqual(calls.map((call) => call[0]), ['save-dialog', 'confirm']);
});

test('smoke用保存先が取消を返した場合はpath検査と書込みを行わない', async () => {
  const calls = [];
  const adapter = createConversationExportFileAdapter({
    paths,
    smokeDestination: () => null,
    fileSystem: {
      async inspectPath(targetPath) { calls.push(['inspect', targetPath]); return null; },
      async writeBytesAtomically(targetPath) { calls.push(['write', targetPath]); },
    },
    getMainWindow: () => ({}),
  });
  assert.equal(await adapter.selectDestination({ session: { title: 'chat' }, format: 'markdown', fileName: 'chat.md' }), null);
  assert.deepEqual(calls, []);
});

test('保存先のリンクを拒否し、UTF-8を原子的に書き込む', async () => {
  const writes = [];
  let selectedPath = 'C:/exports/chat.json';
  const fileSystem = {
    async inspectPath(path) {
      if (String(path).includes('linked')) return { isDirectory: true, isSymbolicLink: true };
      if (String(path).endsWith('chat.json')) return null;
      if (String(path).includes('exports') || String(path).endsWith(':\\')) return { isDirectory: true, isSymbolicLink: false };
      return { isDirectory: true, isSymbolicLink: false };
    },
    async writeBytesAtomically(path, bytes) { writes.push([path, bytes]); },
  };
  const adapter = createConversationExportFileAdapter({ paths, dialog: { async showSaveDialog() { return { filePath: selectedPath }; } },
    fileSystem, getMainWindow: () => ({}) });
  const destination = await adapter.selectDestination({ session: { title: 'chat' }, format: 'json', fileName: 'chat.json' });
  await adapter.write(destination.path, '会話');
  assert.equal(writes[0][0], 'C:/exports/chat.json');
  assert.ok(writes[0][1] instanceof Uint8Array);
  assert.equal(new TextDecoder().decode(writes[0][1]), '会話');
  selectedPath = 'C:/linked/chat.json';
  await assert.rejects(adapter.selectDestination({ session: {}, format: 'json', fileName: 'chat.json' }), { code: 'UNSAFE_DIRECTORY' });
});

test('Conversation export adapterはNode Bufferを参照せずWeb UTF-8 bytesを書き込む', async () => {
  const source = await readFile(new URL('../../src/electron/conversation-export-file-adapter.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bBuffer\b/u);
});
