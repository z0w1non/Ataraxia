import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createWorkspaceMediaFilePort } from '../../src/platform/workspace-media-file-port.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

const root = path.resolve('C:/synthetic/session/workspace');
const png = Buffer.from('89504e470d0a1a0a00000000', 'hex');

test('動画の読取は明示したプレビュー経路に限る', async () => {
  const data = Buffer.from('000000186674797069736f6d0000000069736f6d6d703432', 'hex');
  const { port } = createPort({ selected: path.join(root, 'clips', 'a.mp4'), data });
  const options = { workspaceRoot: root, paths: ['clips/a.mp4'], maxFileBytes: 1024, maxTotalBytes: 1024 };
  await assert.rejects(port.readSelected(options));
  const [video] = await port.readSelected({ ...options, videoPreview: true });
  assert.equal(video.kind, 'video'); assert.equal(video.mime_type, 'video/mp4');
  await assert.rejects(port.pick({ workspaceRoot: root, kind: 'video' }));
});

function createPort({ selected = path.join(root, 'images', 'sample.png'), linked = false, data = png } = {}) {
  let opened;
  const port = createWorkspaceMediaFilePort({
    paths: createNodePathAdapter(),
    showOpenDialog: async (_window, options) => { opened = options; return { canceled: false, filePaths: [selected] }; },
    fileSystem: {
      realpath: async (value) => path.resolve(value),
      lstat: async (value) => ({ isFile: () => path.resolve(value) === path.resolve(selected), isDirectory: () => true,
        isSymbolicLink: () => linked && path.resolve(value) === path.resolve(selected) }),
      readFile: async () => data,
    },
  });
  return { port, getOptions: () => opened };
}

test('opens only a single supported image inside the current workspace and returns validated bytes', async () => {
  const { port, getOptions } = createPort();
  const result = await port.pick({ workspaceRoot: root, kind: 'image' });
  assert.equal(result.path, 'images/sample.png');
  assert.equal(result.mime_type, 'image/png');
  assert.equal(result.data_base64, png.toString('base64'));
  assert.deepEqual(getOptions().filters[0].extensions, ['png', 'jpg', 'jpeg', 'webp']);
});

test('treats cancel as no selection and rejects outside files, links, and media over 10 MiB', async () => {
  const canceled = createWorkspaceMediaFilePort({ paths: createNodePathAdapter(),
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }), fileSystem: {
    realpath: async (value) => value, lstat: async () => ({}), readFile: async () => Buffer.alloc(0),
  } });
  assert.equal(await canceled.pick({ workspaceRoot: root, kind: 'image' }), null);
  await assert.rejects(createPort({ selected: path.resolve('C:/other/image.png') }).port.pick({ workspaceRoot: root, kind: 'image' }));
  await assert.rejects(createPort({ linked: true }).port.pick({ workspaceRoot: root, kind: 'image' }));
  await assert.rejects(createPort({ data: Buffer.alloc(10_485_761) }).port.pick({ workspaceRoot: root, kind: 'image' }));
});

test('uses injected POSIX path rules on a Windows host for media selection', async () => {
  const paths = createNodePathAdapter({ platform: 'linux' });
  const root = '/synthetic/workspace';
  const selected = '/synthetic/workspace/images/sample.png';
  const inspected = [];
  const port = createWorkspaceMediaFilePort({
    paths,
    showOpenDialog: async () => ({ canceled: false, filePaths: [selected] }),
    fileSystem: {
      realpath: async (value) => paths.pathApi.resolve(value),
      lstat: async (value) => {
        inspected.push(value);
        return { isFile: () => value === selected, isDirectory: () => value !== selected, isSymbolicLink: () => false };
      },
      readFile: async () => png,
    },
  });

  const result = await port.pick({ workspaceRoot: root, kind: 'image' });
  assert.equal(result.path, 'images/sample.png');
  assert.deepEqual(inspected, ['/synthetic/workspace/images', selected]);
});

test('reads selected media paths with metadata and enforces per-file and aggregate byte limits', async () => {
  const { port } = createPort();
  const selected = await port.readSelected({ workspaceRoot: root, paths: ['images/sample.png'],
    maxFileBytes: 1024, maxTotalBytes: 1024 });
  assert.deepEqual(selected.map(({ path, mime_type, sha256, byte_length }) => ({ path, mime_type, sha256, byte_length })), [{
    path: 'images/sample.png', mime_type: 'image/png',
    sha256: '1b56b50ac4e976f488f128cabdcdffb2fc9331d6974bb9968131a415d14ade24', byte_length: 12,
  }]);
  await assert.rejects(port.readSelected({ workspaceRoot: root, paths: ['images/sample.png'], maxFileBytes: 8, maxTotalBytes: 1024 }), RangeError);
  await assert.rejects(port.readSelected({ workspaceRoot: root, paths: ['../outside.png'], maxFileBytes: 1024, maxTotalBytes: 1024 }));
});

test('旧タスクのメディア収集は除外ディレクトリ・リンク・サイズ上限を適用する', async () => {
  const paths = createNodePathAdapter({ platform: 'linux' });
  const root = '/synthetic/workspace';
  const listed = [];
  const read = [];
  const tree = {
    [root]: [
      { name: 'a.png', isFile: true, size: 12 }, { name: 'large.jpg', isFile: true, size: 99 },
      { name: '.git', isDirectory: true }, { name: 'images', isDirectory: true },
      { name: 'linked', isDirectory: true, isSymbolicLink: true },
    ],
    [`${root}/images`]: [{ name: 'b.png', isFile: true, size: 12 }],
  };
  const port = createWorkspaceMediaFilePort({ paths, showOpenDialog: async () => null, fileSystem: {
    realpath: async (value) => value,
    lstat: async () => ({ isFile: () => true, isDirectory: () => true, isSymbolicLink: () => false, size: 12 }),
    listEntries: async (directory) => { listed.push(directory); return tree[directory] ?? []; },
    readFile: async (file) => { read.push(file); return png; },
  } });
  const media = await port.discoverLegacy({ workspaceRoot: root, maxFileBytes: 16, maxTotalBytes: 16, ignoredDirectories: ['.git'] });
  assert.deepEqual(media.map((item) => item.path), ['a.png']);
  assert.deepEqual(listed.sort(), [root, `${root}/images`]);
  assert.deepEqual(read, [`${root}/a.png`]);
});

test('旧タスクのメディア収集は設定された拡張子以外を読み込まない', async () => {
  const paths = createNodePathAdapter({ platform: 'linux' });
  const root = '/synthetic/workspace';
  const read = [];
  const port = createWorkspaceMediaFilePort({ paths, showOpenDialog: async () => null, fileSystem: {
    realpath: async (value) => value,
    lstat: async () => ({ isFile: () => true, isDirectory: () => true, isSymbolicLink: () => false, size: 12 }),
    listEntries: async () => [{ name: 'a.png', isFile: true, size: 12 }],
    readFile: async (file) => { read.push(file); return png; },
  } });
  assert.deepEqual(await port.discoverLegacy({ workspaceRoot: root, maxFileBytes: 16, maxTotalBytes: 16,
    mediaExtensions: ['.wav'] }), []);
  assert.deepEqual(read, []);
  assert.deepEqual((await port.discoverLegacy({ workspaceRoot: root, maxFileBytes: 16, maxTotalBytes: 16,
    mediaExtensions: ['.PNG'] })).map((item) => item.path), ['a.png']);
  await assert.rejects(port.discoverLegacy({ workspaceRoot: root, maxFileBytes: 16, maxTotalBytes: 16,
    mediaExtensions: ['.exe'] }), TypeError);
});
