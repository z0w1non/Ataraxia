import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { createMstyPromptLibraryFileAdapter } from '../../src/electron/msty-prompt-library-file-adapter.js';

const paths = createNodePathAdapter();

function fakeTree(entries) {
  const calls = [];
  const key = (value) => value.replaceAll('\\', '/').replace(/^[A-Za-z]:/u, '');
  return {
    calls,
    async realpath(value) { return path.resolve(value); },
    async lstat(value) { return entries[key(value)] ?? { isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, size: 1 }; },
    async readdir(value) { return (entries[`${key(value)}/children`] ?? []).map((name) => ({ name })); },
    async readFile(value) { calls.push(key(value)); return entries[key(value)].bytes; },
  };
}

test('選択したMsty folderの対象Markdownだけを読み、未知file本文は開かない', async () => {
  const fs = fakeTree({
    '/library': { isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false },
    '/library/children': ['Research'],
    '/library/Research': { isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false },
    '/library/Research/children': ['system.md', 'notes.txt'],
    '/library/Research/system.md': { isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, size: 4, bytes: Buffer.from('Plan') },
    '/library/Research/notes.txt': { isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, size: 6, bytes: Buffer.from('secret') },
  });
  const adapter = createMstyPromptLibraryFileAdapter({ fs, paths, dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['/library'] }; } } });
  assert.deepEqual(await adapter.selectAndRead(), { files: [
    { relative_path: 'Research/system.md', content: 'Plan' }, { relative_path: 'Research/notes.txt', content: '' },
  ] });
  assert.deepEqual(fs.calls, ['/library/Research/system.md']);
});

test('Msty importはNode Buffer以外のUint8Arrayも読み込める', async () => {
  const bytes = new TextEncoder().encode('Portable Msty text');
  const fs = fakeTree({
    '/library': { isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false },
    '/library/children': ['Research'],
    '/library/Research': { isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false },
    '/library/Research/children': ['system.md'],
    '/library/Research/system.md': { isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, size: bytes.length, bytes },
  });
  const adapter = createMstyPromptLibraryFileAdapter({ fs, paths, dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['/library'] }; } } });
  assert.deepEqual(await adapter.selectAndRead(), { files: [{ relative_path: 'Research/system.md', content: 'Portable Msty text' }] });
});

test('Msty folder adapterはsymlink、入れ子、過大file、不正UTF-8を拒否する', async () => {
  async function run(entries) {
    return createMstyPromptLibraryFileAdapter({ fs: fakeTree(entries), paths, dialog: { async showOpenDialog() { return { canceled: false, filePaths: ['/library'] }; } } }).selectAndRead();
  }
  const folder = { isDirectory: () => true, isFile: () => false, isSymbolicLink: () => false };
  const file = (bytes) => ({ isDirectory: () => false, isFile: () => true, isSymbolicLink: () => false, size: bytes.length, bytes });
  await assert.rejects(run({ '/library': { ...folder, isSymbolicLink: () => true } }), { code: 'MSTY_PROMPT_PATH_UNSAFE' });
  await assert.rejects(run({ '/library': folder, '/library/children': ['A'], '/library/A': folder, '/library/A/children': ['nested'], '/library/A/nested': folder }), { code: 'MSTY_PROMPT_NESTED_FOLDER' });
  await assert.rejects(run({ '/library': folder, '/library/children': ['A'], '/library/A': folder, '/library/A/children': ['system.md'], '/library/A/system.md': file(Buffer.alloc(16_385)) }), { code: 'MSTY_PROMPT_SIZE_LIMIT' });
  await assert.rejects(run({ '/library': folder, '/library/children': ['A'], '/library/A': folder, '/library/A/children': ['system.md'], '/library/A/system.md': file(Buffer.from([0xff])) }), { code: 'MSTY_PROMPT_UTF8_INVALID' });
});
