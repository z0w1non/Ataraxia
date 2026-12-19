import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePartialJsonShape, summarizeEvaluationRepairShape } from '../support/partial-json-shape.js';

test('評価補完の診断は形式と具体性だけを記録する', () => {
  const request = { messages: [{ content: 'Return one plain text line: E1 | H1 |' },
    { content: JSON.stringify({ requested_items: ['既存データ'], task: { goal: '実装資料がないため「未確認事項」を記載する。' } }) }] };
  const response = content => ({ choices: [{ message: { content } }] });
  const valid = summarizeEvaluationRepairShape(request, response('E1 | H1 | 利用者IDと認証情報を照合する。 | 不一致なら停止する。'));
  assert.deepEqual(valid, { format: 'line', lineCount: 1, fieldCount: 4, detailValid: true });
  assert.equal(JSON.stringify(valid).includes('利用者ID'), false);
  assert.equal(summarizeEvaluationRepairShape(request, response('説明だけ')).format, 'other');
  assert.equal(summarizeEvaluationRepairShape({}, response('秘密')), null);
});

test('評価補完の診断は全角区切りと箇条書きの構造を本文なしで記録する', () => {
  const request = { messages: [{ content: 'Return one plain text line: E1 | H1 |' },
    { content: JSON.stringify({ requested_items: ['依存関係'], task: {} }) }] };
  const shape = summarizeEvaluationRepairShape(request, { choices: [{ message: {
    content: '- **E1** ｜ H1 ｜ 外部APIの接続を確認する。 ｜ 秘密の判断。',
  } }] });
  assert.deepEqual(shape.structure, { asciiPipes: 0, fullwidthPipes: 3, numberedLines: 1, bulletLines: 1, fenced: false });
  assert.equal(JSON.stringify(shape).includes('秘密'), false);
});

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
