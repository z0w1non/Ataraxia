import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createConversationAttachmentFilePort } from '../../src/platform/conversation-attachment-file-port.js';

const root = path.resolve('C:/synthetic/workspace');
const image = Buffer.from('89504e470d0a1a0a00000000', 'hex');
const audio = Buffer.from('RIFF0000WAVEfmt ', 'ascii');

function fixture(selected, overrides = {}) {
  const files = new Map([
    [path.join(root, 'notes.md'), Buffer.from('synthetic')],
    [path.resolve('C:/synthetic/input.png'), image],
    [path.resolve('C:/synthetic/input.wav'), audio],
  ]);
  const writes = [];
  let options;
  const fileSystem = {
    realpath: async (name) => name,
    lstat: async (name) => ({ isDirectory: () => name === root, isFile: () => files.has(name),
      isSymbolicLink: () => false, size: files.get(name)?.length ?? 0 }),
    readBytes: async (name) => files.get(name),
    createDirectory: async (name) => writes.push(['directory', name]),
    writeBytesExclusive: async (name, bytes) => { writes.push(['file', name]); files.set(name, bytes); },
    deleteFile: async () => {}, removeDirectory: async () => {}, ...overrides,
  };
  const port = createConversationAttachmentFilePort({ paths: createNodePathAdapter(), fileSystem,
    createId: () => 'a'.repeat(32), showOpenDialog: async (_parent, value) => {
      options = value; return { canceled: false, filePaths: selected };
    } });
  return { port, writes, options: () => options };
}

test('共通選択は文書と画像・音声を判別し、外部媒体を安全な保存先へ取り込む', async () => {
  const { port, writes, options } = fixture([path.join(root, 'notes.md'), path.resolve('C:/synthetic/input.png')]);
  const result = await port.pick({ workspaceRoot: root });
  assert.deepEqual(options().properties, ['openFile', 'multiSelections']);
  assert.deepEqual(result.map((item) => item.kind), ['document', 'image']);
  assert.equal(result[0].path, 'notes.md');
  assert.match(result[1].path, /^attachments-a{32}\/\d+-input\.png$/u);
  assert.equal(result[1].media.mime_type, 'image/png');
  assert.equal(writes.length, 2);
});

test('音声を判別し、不正な媒体やリンクは書込み前に拒否する', async () => {
  const { port } = fixture([path.resolve('C:/synthetic/input.wav')]);
  assert.equal((await port.pick({ workspaceRoot: root }))[0].kind, 'audio');
  const unsafe = fixture([path.resolve('C:/synthetic/input.png')], {
    realpath: async (name) => name.endsWith('.png') ? path.resolve('C:/other/input.png') : name,
  });
  await assert.rejects(unsafe.port.pick({ workspaceRoot: root }));
  assert.deepEqual(unsafe.writes, []);
});
