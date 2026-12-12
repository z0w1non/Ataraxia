import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createWorkspaceReferenceFilePort } from '../../src/platform/workspace-reference-file-port.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

const root = path.resolve('synthetic-reference-picker-root');
const body = Buffer.from('Selected PDF-free text.');
const sha = createHash('sha256').update(body).digest('hex');

function setup({ result = { canceled: false, filePaths: [path.join(root, 'docs', 'brief.md')] }, linked = new Set() } = {}) {
  const dialogCalls = [];
  const fileSystem = {
    async realpath(target) { return path.resolve(target); },
    async lstat(target) {
      if (linked.has(target)) return { isSymbolicLink: () => true, isFile: () => false, isDirectory: () => false, size: 0 };
      if (target === root || target === path.join(root, 'docs')) return { isSymbolicLink: () => false, isFile: () => false, isDirectory: () => true, size: 0 };
      if (target === path.join(root, 'docs', 'brief.md')) return { isSymbolicLink: () => false, isFile: () => true, isDirectory: () => false, size: body.length };
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    },
    async readFile() { return Buffer.from(body); },
  };
  const port = createWorkspaceReferenceFilePort({
    paths: createNodePathAdapter(),
    showOpenDialog: async (_window, options) => { dialogCalls.push(options); return result; }, fileSystem,
  });
  return { port, dialogCalls };
}

test('selects bounded workspace documents and returns only relative paths and source hashes', async () => {
  const { port, dialogCalls } = setup();
  assert.deepEqual(await port.pick({ workspaceRoot: root }), [{ path: 'docs/brief.md', sha256: sha }]);
  assert.deepEqual(dialogCalls[0].properties, ['openFile', 'multiSelections']);
  assert.equal(dialogCalls[0].filters[0].extensions.includes('pdf'), true);
  assert.equal(JSON.stringify(dialogCalls).includes(body.toString()), false);
});

test('returns no attachments on cancel and rejects files outside the workspace or symbolic links', async () => {
  assert.deepEqual(await setup({ result: { canceled: true, filePaths: [] } }).port.pick({ workspaceRoot: root }), []);
  await assert.rejects(setup({ result: { canceled: false, filePaths: [path.resolve('outside.md')] } }).port.pick({ workspaceRoot: root }), /inside the active workspace/u);
  await assert.rejects(setup({ linked: new Set([path.join(root, 'docs', 'brief.md')]) }).port.pick({ workspaceRoot: root }), /linked|regular file/iu);
});

test('uses injected POSIX path rules and preserves case-distinct files and backslashes in basenames', async () => {
  const paths = createNodePathAdapter({ platform: 'linux' });
  const root = '/synthetic/workspace';
  const selected = [
    '/synthetic/workspace/docs/Guide.md',
    '/synthetic/workspace/docs/guide.md',
    '/synthetic/workspace/docs/draft\\notes.md',
  ];
  const port = createWorkspaceReferenceFilePort({
    paths,
    showOpenDialog: async () => ({ canceled: false, filePaths: selected }),
    fileSystem: {
      realpath: async (value) => paths.pathApi.resolve(value),
      lstat: async (value) => {
        const file = selected.includes(value);
        return { isSymbolicLink: () => false, isFile: () => file, isDirectory: () => !file, size: body.length };
      },
      readFile: async () => Buffer.from(body),
    },
  });

  const references = await port.pick({ workspaceRoot: root });
  assert.deepEqual(references.map(({ path: relativePath }) => relativePath), [
    'docs/Guide.md', 'docs/guide.md', 'docs/draft\\notes.md',
  ]);
});
