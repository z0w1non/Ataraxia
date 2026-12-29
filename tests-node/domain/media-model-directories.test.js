import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidMediaModelDirectories } from '../../src/domain/media-model-directories.js';

test('管理保存先は絶対パスだけを重複なく受け付ける', () => {
  assert.equal(isValidMediaModelDirectories([]), true);
  assert.equal(isValidMediaModelDirectories(['F:\\Models', '\\\\server\\share', '/models']), true);
  for (const paths of [['relative'], [''], ['F:\\Models', 'f:/models/'], ['F:\\Models\\..\\other'],
    ['/models/./x'], ['/models\nother'], Array(8).fill('/models')]) {
    assert.equal(isValidMediaModelDirectories(paths), false);
  }
});
