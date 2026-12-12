import test from 'node:test';
import assert from 'node:assert/strict';
import { createConversationImportFileReader } from '../../src/platform/conversation-import-file-reader.js';
import { createStoredZip } from '../fixtures/stored-zip.js';

test('CLI reader dispatches bounded JSON/JSONL reads and strips a UTF-8 BOM', async () => {
  const calls = [];
  const reader = createConversationImportFileReader({ fileSystem: {
    async readUtf8Text(filePath, limit) { calls.push([filePath, limit]); return '\uFEFF{}'; },
    async readFileBytes() { throw new Error('ZIP read was not expected'); },
  } });
  assert.deepEqual(await reader.readFile('history.json'), { content: '{}', format: 'json' });
  assert.deepEqual(await reader.readFile('history.JSONL'), { content: '{}', format: 'jsonl' });
  assert.deepEqual(calls, [['history.json', 16_777_216], ['history.JSONL', 16_777_216]]);
});

test('CLI reader resolves supported import formats through the injected Node path API', async () => {
  const extensions = [];
  const reader = createConversationImportFileReader({
    pathApi: { extname(value) { extensions.push(value); return '.jsonl'; } },
    fileSystem: { async readUtf8Text() { return '{}'; }, async readFileBytes() { throw new Error('unexpected binary read'); } },
  });
  assert.deepEqual(await reader.readFile('virtual/import'), { content: '{}', format: 'jsonl' });
  assert.deepEqual(extensions, ['virtual/import']);
});

test('CLI reader rejects unsupported extensions before reading and extracts ChatGPT ZIP in memory', async () => {
  const content = '[{"id":"chat"}]';
  const calls = [];
  const reader = createConversationImportFileReader({ fileSystem: {
    async readUtf8Text() { calls.push('text'); return ''; },
    async readFileBytes(filePath, limit) { calls.push([filePath, limit]); return createStoredZip('conversations.json', content); },
  } });
  await assert.rejects(reader.readFile('payload.exe'), { code: 'CONVERSATION_IMPORT_FORMAT_UNSUPPORTED' });
  assert.deepEqual(await reader.readFile('export.zip'), { content, format: 'json' });
  assert.deepEqual(calls, [['export.zip', 268_435_456]]);
});
