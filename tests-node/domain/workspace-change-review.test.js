import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceChangeReview, projectWorkspaceChangeReview } from '../../src/domain/workspace-change-review.js';

test('変更確認は検証済み計画の行差分と許可済みコマンド識別子だけを保持する', () => {
  const review = createWorkspaceChangeReview([
    { relativePath: 'src/a.txt', beforeExists: true, afterExists: true,
      beforeBytes: Buffer.from('a\nsecret-old\nz\n'), afterBytes: Buffer.from('a\nsecret-new\nz\n'),
      beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) },
  ], [{ id: 'test', executable: 'private', arguments: ['secret-argument'] }]);
  assert.deepEqual(review.files, [{ path: 'src/a.txt', action: 'modify', startLine: 2, removedLines: 1, addedLines: 1,
    ranges: [{ beforeStart: 2, afterStart: 2, removed: 1, added: 1 }],
    beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) }]);
  assert.deepEqual(review.commandIds, ['test']);
  assert.doesNotMatch(JSON.stringify(review), /secret|private/u);
  assert.deepEqual(projectWorkspaceChangeReview(review), review);
});

test('離れた変更の範囲を行番号だけで示し不正な範囲を拒否する', () => {
  const review = createWorkspaceChangeReview([{ relativePath: 'a.txt', beforeExists: true, afterExists: true,
    beforeBytes: Buffer.from('first\nold\nkeep\nkeep2\nold2\nlast'),
    afterBytes: Buffer.from('first\nnew\nextra\nkeep\nkeep2\nnew2\nlast'),
    beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) }], []);
  assert.deepEqual(review.files[0].ranges, [
    { beforeStart: 2, afterStart: 2, removed: 1, added: 2 },
    { beforeStart: 5, afterStart: 6, removed: 1, added: 1 },
  ]);
  assert.equal(review.files[0].removedLines, 2);
  assert.equal(review.files[0].addedLines, 3);
  assert.doesNotMatch(JSON.stringify(review), /first|old|keep|extra|new/u);
  const file = review.files[0];
  assert.equal(projectWorkspaceChangeReview({ ...review, files: [{ ...file,
    ranges: [{ ...file.ranges[0], body: 'private' }] }] }), null);
  assert.equal(projectWorkspaceChangeReview({ ...review, files: [{ ...file,
    ranges: [{ ...file.ranges[0], beforeStart: 0 }] }] }), null);
});

test('大きな変更は計算量を制限した単一範囲にまとめる', () => {
  const review = createWorkspaceChangeReview([{ relativePath: 'a.txt', beforeExists: true, afterExists: true,
    beforeBytes: Buffer.from(Array.from({ length: 300 }, (_, i) => 'a' + i).join('\n')),
    afterBytes: Buffer.from(Array.from({ length: 300 }, (_, i) => 'b' + i).join('\n')),
    beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) }], []);
  assert.deepEqual(review.files[0].ranges, [{ beforeStart: 1, afterStart: 1, removed: 300, added: 300 }]);
});

test('不正な保存済み確認情報は表示せず、作成と削除を区別する', () => {
  const item = { relativePath: 'a.txt', beforeExists: false, afterExists: true, beforeBytes: Buffer.alloc(0),
    afterBytes: Buffer.from('hello'), beforeHash: 'a'.repeat(64), afterHash: 'b'.repeat(64) };
  const review = createWorkspaceChangeReview([item, { ...item, relativePath: 'b.txt', beforeExists: true,
    afterExists: false, afterBytes: null, afterHash: '' }], []);
  assert.deepEqual(review.files.map((file) => file.action), ['create', 'delete']);
  assert.equal(projectWorkspaceChangeReview({ ...review, commandIds: ['bad id'] }), null);
  assert.equal(projectWorkspaceChangeReview({ ...review, files: [{ ...review.files[0], path: '../escape' }] }), null);
  assert.equal(projectWorkspaceChangeReview({ ...review, files: [{ ...review.files[0], startLine: 0 }] }), null);
});
