import test from 'node:test';
import assert from 'node:assert/strict';
import { readConversationMediaPreview } from '../../src/application/conversation-media-preview.js';
import { conversationMediaKind, conversationPreviewKind, validateConversationVideoPreview } from '../../src/domain/media-attachments.js';

const request = { projectName: '研究', sessionId: 'session-a', entryId: 'entry-a', index: 0 };
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]).toString('base64');
function fixture() {
  const calls = [];
  return { calls, ports: {
    getConversation: async (...args) => { calls.push(['conversation', ...args]); return { entries: [
      { entry_id: 'entry-a', kind: 'user_query', attachments: ['images/a.png', '../private.wav'] },
      { entry_id: 'entry-b', kind: 'assistant_report', attachments: ['images/a.png'] },
    ] }; },
    getExecutionData: async (...args) => { calls.push(['task', ...args]); return { task: 'task' }; },
    resolveWorkspace: async (value) => { calls.push(['workspace', value]); return '/workspace'; },
    readSelected: async (value) => { calls.push(['read', value]); return [{ kind: 'image', path: 'images/a.png',
      mime_type: 'image/png', data_base64: png, byte_length: 12 }]; },
  } };
}

test('保存済みの依頼添付だけを作業領域から上限付きで読む', async () => {
  const { calls, ports } = fixture();
  assert.deepEqual(await readConversationMediaPreview(request, ports), { kind: 'image', mimeType: 'image/png', base64: png });
  assert.deepEqual(calls[2], ['workspace', { projectName: '研究', sessionId: 'session-a', task: 'task' }]);
  assert.deepEqual(calls[3], ['read', { workspaceRoot: '/workspace', paths: ['images/a.png'],
    maxFileBytes: 10 * 1024 * 1024, maxTotalBytes: 10 * 1024 * 1024 }]);
});

test('不正な依頼・添付・経路ではファイルを読まない', async () => {
  for (const override of [{ index: -1 }, { index: 16 }, { index: 1 }, { entryId: 'entry-b' },
    { entryId: 'missing' }, { projectName: '../private' }, { sessionId: '../session' }]) {
    const { calls, ports } = fixture();
    await assert.rejects(readConversationMediaPreview({ ...request, ...override }, ports));
    assert.ok(!calls.some(([name]) => name === 'task' || name === 'read'));
  }
  for (const path of ['../a.png', '/a.png', 'C:/a.png', 'a\\b.png', 'a.svg', 'a.png.']) assert.equal(conversationMediaKind(path), null);
  assert.equal(conversationMediaKind('音声/録音.FLAC'), 'audio');
});

test('形式の偽装と異なるファイルの応答を拒否する', async () => {
  for (const media of [{ kind: 'audio' }, { kind: 'image', path: 'other.png' },
    { kind: 'image', path: 'images/a.png', mime_type: 'image/png', data_base64: 'AAAA', byte_length: 3 }]) {
    const { ports } = fixture();
    ports.readSelected = async () => [media];
    await assert.rejects(readConversationMediaPreview(request, ports));
  }
});

test('読み込み中に添付または作業領域が変わった場合は返さない', async () => {
  for (const change of ['attachment', 'workspace']) {
    const { ports } = fixture();
    let changed = false;
    const read = ports.readSelected;
    ports.readSelected = async value => { const result = await read(value); changed = true; return result; };
    ports.getConversation = async () => ({ entries: [{ entry_id: 'entry-a', kind: 'user_query',
      attachments: [changed && change === 'attachment' ? 'images/b.png' : 'images/a.png'] }] });
    ports.resolveWorkspace = async () => changed && change === 'workspace' ? '/other' : '/workspace';
    await assert.rejects(readConversationMediaPreview(request, ports), /unavailable/u);
  }
});

test('動画プレビューは保存済み添付だけを読み、モデル入力形式を拡張しない', async () => {
  const bytes = Buffer.from('000000186674797069736f6d0000000069736f6d6d703432', 'hex');
  const media = { kind: 'video', path: 'clips/a.mp4', mime_type: 'video/mp4',
    data_base64: bytes.toString('base64'), byte_length: bytes.length };
  const { ports } = fixture();
  ports.getConversation = async () => ({ entries: [{ entry_id: 'entry-a', kind: 'user_query', attachments: [media.path] }] });
  ports.readSelected = async options => { assert.equal(options.videoPreview, true); return [media]; };
  assert.equal(conversationMediaKind(media.path), null);
  assert.equal(conversationPreviewKind(media.path), 'video');
  assert.equal(conversationPreviewKind('../a.mp4'), null);
  assert.deepEqual(await readConversationMediaPreview(request, ports), { kind: 'video', mimeType: 'video/mp4', base64: media.data_base64 });
  for (const invalid of [{ ...media, mime_type: 'text/html' }, { ...media, byte_length: 1 },
    { ...media, data_base64: Buffer.alloc(24).toString('base64') }]) assert.throws(() => validateConversationVideoPreview(invalid));
});
