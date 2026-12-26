import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWindowsArchiveListing } from '../../src/platform/windows-7z-extraction.js';

test('Windows の展開一覧はリンク、逸脱、重複と容量超過を拒否する', () => {
  const dir = 'drwxr-xr-x  0 0 0 0 12 26 23:39 root/';
  const file = '-rw-r--r--  0 0 0 9 12 26 23:39 root/file name';
  assert.deepEqual(validateWindowsArchiveListing('root/\nroot/file name\n', dir + '\n' + file, 9), { count: 2, bytes: 9 });
  for (const [names, details, limit] of [
    ['../escape', '-rw-r--r-- 0 0 0 1 12 26 23:39 ../escape', 10],
    ['root/link', 'lrwxrwxrwx 0 0 0 1 12 26 23:39 root/link', 10],
    ['root/file name', file, 8],
    ['root/file name\nroot/file name', file + '\n' + file, 20],
    ['root/file name', file + ' link to elsewhere', 20],
  ]) assert.throws(() => validateWindowsArchiveListing(names, details, limit), { code: 'ASSET_INTEGRITY_FAILED' });
});
