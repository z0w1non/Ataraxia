import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { effectiveDirectories } from '../../src/domain/effective-directories.js';

test('標準探索先を先に保ち、絶対パスだけを OS の規則で重複排除する', () => {
  assert.deepEqual(effectiveDirectories(['C:\\Models'], ['c:\\models\\.', 'D:\\Other', 'relative', null], path.win32),
    ['C:\\Models', 'D:\\Other']);
  assert.deepEqual(effectiveDirectories(['/models'], ['/models/.', '/other'], path.posix), ['/models', '/other']);
});
