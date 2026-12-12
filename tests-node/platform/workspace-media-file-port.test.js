import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createWorkspaceMediaFilePort } from '../../src/platform/workspace-media-file-port.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

const root = path.resolve('C:/synthetic/session/workspace');
const png = Buffer.from('89504e470d0a1a0a00000000', 'hex');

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
