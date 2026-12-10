import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createModelFileSystemAdapter } from '../../src/platform/model-file-system-adapter.js';

function entry(name, type) {
  return { name, isSymbolicLink: () => type === 'link', isDirectory: () => type === 'directory', isFile: () => type === 'file' };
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
