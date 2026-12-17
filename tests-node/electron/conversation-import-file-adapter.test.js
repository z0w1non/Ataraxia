import test from 'node:test';
import assert from 'node:assert/strict';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createConversationImportFileAdapter } from '../../src/electron/conversation-import-file-adapter.js';
import { getConversationImportChoices, importConversation } from '../../src/domain/conversation-import.js';
import { createStoredZip } from '../fixtures/stored-zip.js';

const paths = createNodePathAdapter();

test('JSON/JSONLファイルだけを読み、取消時は読み込まない', async () => {
  const calls = [];
  let selection = { canceled: false, filePaths: ['C:/imports/history.jsonl'] };
  const adapter = createConversationImportFileAdapter({
    paths,
    dialog: { async showOpenDialog(_window, options) { calls.push(options); return selection; } },
    fileSystem: { async readUtf8Text(path, limit) { calls.push([path, limit]); return '{"record_type":"session"}'; }, async readFileBytes() { throw new Error('unexpected byte read'); } },
    getMainWindow: () => ({}),
  });
  assert.deepEqual(await adapter.selectAndRead(), { content: '{"record_type":"session"}', format: 'jsonl' });
  selection = { canceled: true, filePaths: [] };
  assert.equal(await adapter.selectAndRead(), null);
  assert.deepEqual(calls[1], ['C:/imports/history.jsonl', 16_777_216]);
  assert.equal(calls.length, 3);
});

test('unsupported extensionをファイル読込前に拒否する', async () => {
  let reads = 0;
  const adapter = createConversationImportFileAdapter({
    paths,
    dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['C:/imports/unsafe.exe'] }; } },
    fileSystem: { async readUtf8Text() { reads += 1; return ''; }, async readFileBytes() { reads += 1; return Buffer.alloc(0); } }, getMainWindow: () => ({}),
  });
  await assert.rejects(adapter.selectAndRead(), { code: 'CONVERSATION_IMPORT_FORMAT_UNSUPPORTED' });
  assert.equal(reads, 0);
});

test('ChatGPT ZIPだけを上限付きで読み、conversations.jsonをJSON importへ渡す', async () => {
  const calls = [];
  const exportContent = JSON.stringify([{ id: 'zip-chat', title: 'ZIP conversation', current_node: 'answer', mapping: {
    root: { id: 'root', parent: null, message: null },
    user: { id: 'user', parent: 'root', message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['Question from ZIP'] } } },
    answer: { id: 'answer', parent: 'user', message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Answer from ZIP'] } } },
  } }]);
  const archive = createStoredZip('user/conversations.json', exportContent);
  const adapter = createConversationImportFileAdapter({
    paths,
    dialog: { async showOpenDialog(_window, options) { calls.push(options); return { canceled: false, filePaths: ['C:/imports/chatgpt.zip'] }; } },
    fileSystem: { async readUtf8Text() { throw new Error('unexpected text read'); }, async readFileBytes(filePath, limit) { calls.push([filePath, limit]); return archive; } },
    getMainWindow: () => ({}),
  });
  const selected = await adapter.selectAndRead();
  assert.deepEqual(selected, { content: exportContent, format: 'json' });
  const choice = getConversationImportChoices(selected)[0];
  let sequence = 1;
  const imported = importConversation({ ...selected, conversationId: choice.id,
    now: () => new Date('2026-12-04T00:00:00Z'),
    createId: () => `00000000-0000-4000-8000-${String(sequence++).padStart(12, '0')}` });
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.body), ['Question from ZIP', 'Answer from ZIP']);
  assert.deepEqual(calls[1], ['C:/imports/chatgpt.zip', 268_435_456]);
  assert.deepEqual(calls[0].filters[0].extensions, ['json', 'jsonl', 'zip']);
});

test('GUI smoke fixture列はJSON入力後に合成ZIPを本番reader経路で読む', async () => {
  const content = JSON.stringify([{ id: 'smoke-chat', title: 'ZIP imported smoke', current_node: 'answer', mapping: {
    root: { id: 'root', parent: null, message: null },
    user: { id: 'user', parent: 'root', message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['Smoke question'] } } },
    answer: { id: 'answer', parent: 'user', message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Smoke answer'] } } },
  } }]);
  const archive = createStoredZip('conversations.json', content);
  const reads = [];
  const adapter = createConversationImportFileAdapter({
    paths,
    smokeInputs: [{ format: 'json', content: '[]' }, { filePath: 'C:/owned/chatgpt.zip' }, { filePath: 'C:/owned/chatgpt.zip' }],
    fileSystem: {
      async readUtf8Text() { throw new Error('unexpected text read'); },
      async readFileBytes(filePath, limit) { reads.push([filePath, limit]); return archive; },
    },
    dialog: { async showOpenDialog() { throw new Error('smoke fixture should not open a native picker'); } },
    getMainWindow: () => ({}),
  });

  assert.deepEqual(await adapter.selectAndRead(), { format: 'json', content: '[]' });
  assert.deepEqual(await adapter.selectAndRead(), { format: 'json', content });
  assert.deepEqual(await adapter.selectAndRead(), { format: 'json', content });
  assert.deepEqual(reads, [['C:/owned/chatgpt.zip', 268_435_456], ['C:/owned/chatgpt.zip', 268_435_456]]);
  await assert.rejects(adapter.selectAndRead(), { code: 'CONVERSATION_IMPORT_SMOKE_FIXTURE_EXHAUSTED' });
});

test('複数会話ChatGPT ZIPでは選択IDの会話だけをimportする', async () => {
  const createConversation = (id, title, question, answer) => ({ id, title, current_node: `${id}-answer`, mapping: {
    [`${id}-root`]: { id: `${id}-root`, parent: null, message: null },
    [`${id}-user`]: { id: `${id}-user`, parent: `${id}-root`, message: { author: { role: 'user' }, content: { content_type: 'text', parts: [question] } } },
    [`${id}-answer`]: { id: `${id}-answer`, parent: `${id}-user`, message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: [answer] } } },
  } });
  const exportContent = JSON.stringify([
    createConversation('first-chat', 'First ZIP chat', 'first question', 'first answer'),
    createConversation('selected-chat', 'Selected ZIP chat', 'selected question', 'selected answer'),
  ]);
  const archive = createStoredZip('conversations.json', exportContent);
  const adapter = createConversationImportFileAdapter({
    paths,
    dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['C:/imports/multiple-chatgpt.zip'] }; } },
    fileSystem: { async readUtf8Text() { throw new Error('unexpected text read'); }, async readFileBytes() { return archive; } },
    getMainWindow: () => ({}),
  });

  const selected = await adapter.selectAndRead();
  assert.deepEqual(getConversationImportChoices(selected).map(({ id, title }) => ({ id, title })), [
    { id: 'first-chat', title: 'First ZIP chat' }, { id: 'selected-chat', title: 'Selected ZIP chat' },
  ]);
  let sequence = 1;
  const imported = importConversation({ ...selected, conversationId: 'selected-chat',
    now: () => new Date('2026-12-04T00:00:00Z'),
    createId: () => `00000000-0000-4000-8000-${String(sequence++).padStart(12, '0')}` });
  assert.equal(imported.session_title, 'Selected ZIP chat');
  assert.deepEqual(imported.conversation.entries.map((entry) => entry.body), ['selected question', 'selected answer']);
});

test('GUI smokeの会話importはElectron open-file APIを通して合成ZIPを選択する', async () => {
  const dialogCalls = [];
  const reads = [];
  const adapter = createConversationImportFileAdapter({
    paths,
    dialog: { async showOpenDialog(window, options) { dialogCalls.push({ window, options }); return { canceled: false, filePaths: ['C:/owned/chatgpt.zip'] }; } },
    smokeInputs: [{ filePath: 'C:/owned/chatgpt.zip', viaDialog: true }],
    fileSystem: { async readUtf8Text() { throw new Error('unexpected text read'); }, async readFileBytes(filePath, limit) { reads.push([filePath, limit]); return createStoredZip('conversations.json', '[]'); } },
    getMainWindow: () => ({ id: 'main' }),
  });
  assert.deepEqual(await adapter.selectAndRead(), { content: '[]', format: 'json' });
  assert.equal(dialogCalls.length, 1);
  assert.deepEqual(dialogCalls[0].window, { id: 'main' });
  assert.deepEqual(dialogCalls[0].options.properties, ['openFile']);
  assert.deepEqual(dialogCalls[0].options.filters[0].extensions, ['json', 'jsonl', 'zip']);
  assert.deepEqual(reads, [['C:/owned/chatgpt.zip', 268_435_456]]);
});
