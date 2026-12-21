import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { migrateDesktopData } from '../../src/platform/migrate-desktop-data.js';

test('旧保存先を一度だけ移行し、既存データとリンクを保護する', async () => {
  const entries = new Map(Object.entries({ '/old': 'dir', '/old/config.json': 'local', '/old/projects': 'dir',
    '/old/projects/a': 'old', '/old/projects/link': 'link', '/portable': 'dir', '/portable/config.json': 'portable',
    '/new': 'dir', '/new/projects': 'dir', '/new/projects/a': 'existing' }));
  const missing = () => Object.assign(new Error('missing'), { code: 'ENOENT' });
  const fs = {
    async lstat(p) { if (!entries.has(p)) throw missing(); const v = entries.get(p); return {
      isDirectory: () => v === 'dir', isFile: () => v !== 'dir' && v !== 'link', isSymbolicLink: () => v === 'link' }; },
    async mkdir(p) { entries.set(p, 'dir'); },
    async readdir(p) { return [...entries.keys()].filter((key) => path.posix.dirname(key) === p).map((key) => path.posix.basename(key)); },
    async copyFile(a, b) { if (entries.has(b)) throw Object.assign(new Error('exists'), { code: 'EEXIST' }); entries.set(b, entries.get(a)); },
    async writeFile(p, value) { entries.set(p, value); },
  };
  const options = { fileSystem: fs, pathApi: path.posix, destination: '/new', legacyUserRoot: '/old', legacyExecutableDirectory: '/portable' };
  await migrateDesktopData(options);
  assert.equal(entries.get('/new/config.json'), 'portable');
  assert.equal(entries.get('/new/projects/a'), 'existing');
  assert.equal(entries.has('/new/projects/link'), false);
  assert.equal(entries.get('/old/projects/a'), 'old');
  entries.delete('/new/config.json');
  assert.deepEqual(await migrateDesktopData(options), { copied: 0, skipped: 0 });
  assert.equal(entries.has('/new/config.json'), false);
});

