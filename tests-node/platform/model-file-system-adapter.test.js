import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRunNodeLinkOperationCase } from '../node-test-execution-partitions.js';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createModelFileSystemAdapter } from '../../src/platform/model-file-system-adapter.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';

function entry(name, type) {
  return { name, isSymbolicLink: () => type === 'link', isDirectory: () => type === 'directory', isFile: () => type === 'file' };
}

for (const { platform, root, nested, expectedFile } of [
  { platform: 'win32', root: 'C:\\synthetic\\models', nested: 'C:\\synthetic\\models\\nested', expectedFile: 'C:\\synthetic\\models\\nested\\a.gguf' },
  { platform: 'darwin', root: '/synthetic/models', nested: '/synthetic/models/nested', expectedFile: '/synthetic/models/nested/a.gguf' },
  { platform: 'linux', root: '/synthetic/models', nested: '/synthetic/models/nested', expectedFile: '/synthetic/models/nested/a.gguf' },
]) {
  test(`model inventory follows injected ${platform} path grammar`, async () => {
    const reads = [];
    const adapter = createModelFileSystemAdapter({
      pathApi: createNodePathAdapter({ platform }).pathApi,
      async readdir(directory) {
        reads.push(directory);
        return directory === root ? [entry('nested', 'directory')] : [entry('a.gguf', 'file')];
      },
    });

    assert.deepEqual(await adapter.listModelFiles(root), [{ name: 'nested/a.gguf', path: expectedFile }]);
    assert.deepEqual(reads, [root, nested]);
  });
}

test('model filesystem adapter lists supported files recursively, sorts paths, and skips symbolic links', async () => {
  const root = path.resolve('synthetic-model-root'); const reads = [];
  const directories = new Map([
    [root, [entry('z.gguf', 'file'), entry('nested', 'directory'), entry('linked', 'link'), entry('note.txt', 'file')]],
    [path.join(root, 'nested'), [entry('a.gguf', 'file'), entry('voice.bin', 'file'), entry('ignore.gguf', 'link')]],
  ]);
  const adapter = createModelFileSystemAdapter({
    async readdir(directory) { reads.push(directory); return directories.get(directory) ?? []; },
  });
  assert.deepEqual(await adapter.listModelFiles(root, ['.gguf']), [
    { name: 'nested/a.gguf', path: path.join(root, 'nested', 'a.gguf') },
    { name: 'z.gguf', path: path.join(root, 'z.gguf') },
  ]);
  assert.deepEqual(reads, [root, path.join(root, 'nested')]);
  assert.deepEqual(await adapter.listModelFiles(root, ['.bin', '.gguf']), [
    { name: 'nested/a.gguf', path: path.join(root, 'nested', 'a.gguf') },
    { name: 'nested/voice.bin', path: path.join(root, 'nested', 'voice.bin') },
    { name: 'z.gguf', path: path.join(root, 'z.gguf') },
  ]);
});

test('model inventory skips a real directory symlink or junction without traversing it',
  { skip: !shouldRunNodeLinkOperationCase() }, async () => {
  const ownerId = randomUUID().replaceAll('-', '');
  const tempRoot = await realpath(os.tmpdir());
  const ownedRoot = await mkdtemp(path.join(tempRoot, `ataraxia-model-discovery-${ownerId}-`));
  const marker = path.join(ownedRoot, '.ataraxia-test-owner');
  const modelRoot = path.join(ownedRoot, 'models');
  const nested = path.join(modelRoot, 'nested');
  const linkTarget = path.join(ownedRoot, 'external-models');
  const linkPath = path.join(modelRoot, 'linked-models');
  try {
    await writeFile(marker, ownerId, { encoding: 'utf8', flag: 'wx' });
    await mkdir(nested, { recursive: true });
    await mkdir(linkTarget);
    await writeFile(path.join(modelRoot, 'main.gguf'), 'main', 'utf8');
    await writeFile(path.join(nested, 'nested.gguf'), 'nested', 'utf8');
    await writeFile(path.join(linkTarget, 'hidden.gguf'), 'linked', 'utf8');
    await symlink(linkTarget, linkPath, process.platform === 'win32' ? 'junction' : 'dir');

    const adapter = createModelFileSystemAdapter();
    const files = await adapter.listModelFiles(modelRoot, ['.gguf']);
    assert.deepEqual(files.map(({ name }) => name), ['main.gguf', 'nested/nested.gguf']);
    assert.equal(files.some(({ path: filePath }) => filePath.includes('linked-models')), false);
  } finally {
    const tempRootReal = await realpath(os.tmpdir());
    const rootReal = await realpath(ownedRoot);
    const relative = path.relative(tempRootReal, rootReal);
    const rootInfo = await lstat(ownedRoot);
    if (tempRootReal !== tempRoot || relative !== path.basename(ownedRoot) || path.isAbsolute(relative)
        || !path.basename(ownedRoot).startsWith(`ataraxia-model-discovery-${ownerId}-`)
        || !rootInfo.isDirectory() || rootInfo.isSymbolicLink()
        || await readFile(path.join(rootReal, '.ataraxia-test-owner'), 'utf8') !== ownerId) {
      throw new Error(`Refused to clean unverified model discovery fixture: ${ownedRoot}`);
    }
    try {
      const linkInfo = await lstat(linkPath);
      if (!linkInfo.isSymbolicLink() || await realpath(linkPath) !== linkTarget) {
        throw new Error(`Refused to remove unexpected model discovery link: ${linkPath}`);
      }
      await rm(linkPath, { recursive: false, force: false });
    } catch (error) { if (error?.code !== 'ENOENT') throw error; }
    const assertNoLinks = async (directory) => {
      for (const child of await readdir(directory, { withFileTypes: true })) {
        const childPath = path.join(directory, child.name);
        const info = await lstat(childPath);
        if (info.isSymbolicLink()) throw new Error(`Refused to recursively remove model discovery link: ${childPath}`);
        if (info.isDirectory()) await assertNoLinks(childPath);
      }
    };
    await assertNoLinks(rootReal);
    await rm(rootReal, { recursive: true, force: false });
  }
  await assert.rejects(lstat(ownedRoot), { code: 'ENOENT' });
});

test('model inventory uses host-locale-independent UTF-16 ordering', async () => {
  const root = path.resolve('synthetic-model-root');
  const names = ['Z.gguf', 'a.gguf', 'ä.gguf', '2.gguf', '10.gguf'];
  const adapter = createModelFileSystemAdapter({ async readdir() { return names.map((name) => entry(name, 'file')); } });
  const files = await adapter.listModelFiles(root);
  assert.deepEqual(files.map((item) => item.name), ['10.gguf', '2.gguf', 'Z.gguf', 'a.gguf', 'ä.gguf']);
});

test('model filesystem adapter treats a missing configured directory as an empty inventory', async () => {
  const adapter = createModelFileSystemAdapter({ async readdir() { throw Object.assign(new Error('missing'), { code: 'ENOENT' }); } });
  assert.deepEqual(await adapter.listModelFiles(path.resolve('missing-model-root'), ['.gguf']), []);
});

test('model filesystem adapter rejects invalid roots, extensions, and more than 4096 files', async () => {
  const root = path.resolve('synthetic-model-root');
  const adapter = createModelFileSystemAdapter({ async readdir() {
    return Array.from({ length: 4097 }, (_, index) => entry(`${index}.gguf`, 'file'));
  } });
  await assert.rejects(adapter.listModelFiles('relative', ['.gguf']), /absolute/u);
  await assert.rejects(adapter.listModelFiles(root, ['*.gguf']), /extension/u);
  await assert.rejects(adapter.listModelFiles(root, ['.gguf']), /4096/u);
});
