import test from 'node:test';
import assert from 'node:assert/strict';
import { selectElectronNodeTests, parseElectronNodeSelectionArguments } from './electron-node-test-selection.js';

test('Electron Node変更選択は依存先を含め不明・不整合では全件へ戻す', () => {
  const files = ['a.test.js', 'b.test.js', 'c.test.js'];
  assert.deepEqual(selectElectronNodeTests({ files, selection: { files: ['a.test.js'], fallback: false },
    dependent: ['b.test.js'] }), ['a.test.js', 'b.test.js']);
  for (const selection of [null, { files: [], fallback: true }, { files: ['unknown.test.js'], fallback: false }]) {
    assert.deepEqual(selectElectronNodeTests({ files, selection, dependent: [] }), files);
  }
  assert.deepEqual(selectElectronNodeTests({ files, selection: { files: [], fallback: false }, dependent: [] }), files);
});

test('Electron Nodeは明示変更パスとGit変更選択を区別する', () => {
  assert.deepEqual(parseElectronNodeSelectionArguments([]), { mode: 'all', paths: [] });
  assert.deepEqual(parseElectronNodeSelectionArguments(['--changed']), { mode: 'git', paths: [] });
  assert.deepEqual(parseElectronNodeSelectionArguments(['--changed-path', 'src/a.js']), { mode: 'paths', paths: ['src/a.js'] });
  assert.throws(() => parseElectronNodeSelectionArguments(['--changed-path']));
  assert.throws(() => parseElectronNodeSelectionArguments(['--changed', '--changed-path', 'src/a.js']));
});
