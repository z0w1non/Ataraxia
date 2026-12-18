import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePartialJsonShape } from '../support/partial-json-shape.js';

test('切断JSONの最上位値の長さだけを記録し本文と未知キーを公開しない', () => {
  const shape = summarizePartialJsonShape('{"result":"短い","private-key":{"a":"x,y"},"artifact_sections":{"見出し":"未完');
  assert.deepEqual(shape, { fields: [
    { name: 'result', characters: 4, terminated: true },
    { name: 'other', characters: 11, terminated: true },
    { name: 'artifact_sections', characters: 10, terminated: false },
  ], truncated: true });
  assert.equal(JSON.stringify(shape).includes('private-key'), false);
});

test('完全なJSON・非オブジェクト・エスケープを安全に扱う', () => {
  assert.deepEqual(summarizePartialJsonShape('[]'), { fields: [], truncated: false });
  const shape = summarizePartialJsonShape('{"result":"a\\\"b","role_text":"ok"}');
  assert.equal(shape.truncated, false);
  assert.deepEqual(shape.fields.map(({ name }) => name), ['result', 'role_text']);
  assert.ok(shape.fields.every(({ terminated }) => terminated));
  assert.deepEqual(summarizePartialJsonShape('not json'), { fields: [], truncated: false });
});
