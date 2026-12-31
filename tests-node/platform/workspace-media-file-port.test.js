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
