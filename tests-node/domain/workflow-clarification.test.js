import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decideWorkflowClarification } from '../../src/domain/workflow-clarification.js';

const base = () => ({ request_id: 'turn-1', authorized: true,
  facts: [{ id: 'target', resolved: false }, { id: 'format', resolved: true }] });

test('不足している必須情報だけを質問し既知情報を再質問しない', () => {
  assert.deepEqual(decideWorkflowClarification(base()), {
    action: 'ask', question_ids: ['target'], authorized: false,
  });
  const input = base();
  input.facts[0].resolved = true;
  assert.equal(decideWorkflowClarification(input).action, 'proceed');
});

test('待機中は対応する回答だけを受け取り未回答があれば待機する', () => {
  const input = { ...base(), pending: { request_id: 'turn-1', question_ids: ['target'] } };
  assert.equal(decideWorkflowClarification(input).action, 'wait');
  assert.equal(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-2', answers: [{ id: 'target', value: 'a' }],
  } }).action, 'reject');
  assert.equal(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-1', answers: [{ id: 'target', value: ' ' }],
  } }).action, 'wait');
  assert.equal(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-1', answers: [{ id: 'target', value: 'a' }],
  } }).action, 'resume');
});

test('回答は許可を付与せず取消後は再開しない', () => {
  const input = { ...base(), authorized: false, pending: { request_id: 'turn-1', question_ids: ['target'] } };
  assert.equal(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-1', answers: [{ id: 'target', value: 'a' }],
  } }).authorized, false);
  assert.equal(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-1', cancelled: true,
  } }).action, 'cancel');
  const resolved = { ...base(), authorized: false, facts: [{ id: 'target', resolved: true }] };
  assert.equal(decideWorkflowClarification(resolved).action, 'approval_required');
});

test('重複や対象外の回答および不正な契約を拒否する', () => {
  const input = { ...base(), pending: { request_id: 'turn-1', question_ids: ['target'] } };
  for (const answers of [[{ id: 'format', value: 'a' }],
    [{ id: 'target', value: 'a' }, { id: 'target', value: 'b' }]]) {
    assert.equal(decideWorkflowClarification({ ...input, response: { request_id: 'turn-1', answers } }).action, 'reject');
  }
  assert.throws(() => decideWorkflowClarification({ ...base(), facts: [{ id: 'target', resolved: true }, { id: 'target', resolved: false }] }), TypeError);
});

test('追加で判明した不足は既存の回答だけで再開しない', () => {
  const input = { ...base(), facts: [{ id: 'target', resolved: false }, { id: 'scope', resolved: false }],
    pending: { request_id: 'turn-1', question_ids: ['target'] },
    response: { request_id: 'turn-1', answers: [{ id: 'target', value: 'a' }] } };
  assert.deepEqual(decideWorkflowClarification(input), {
    action: 'ask', question_ids: ['scope'], authorized: false,
  });
});

test('取消と回答の混在を拒否し回答内容を結果へ返さない', () => {
  const input = { ...base(), pending: { request_id: 'turn-1', question_ids: ['target'] } };
  assert.equal(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-1', cancelled: true, answers: [{ id: 'target', value: 'private' }],
  } }).action, 'reject');
  assert.doesNotMatch(JSON.stringify(decideWorkflowClarification({ ...input, response: {
    request_id: 'turn-1', answers: [{ id: 'target', value: 'private' }],
  } })), /private/u);
});

test('確認質問の合成評価は全ケースの結果と終了状態を返す', () => {
  const script = fileURLToPath(new URL('../../scripts/evaluate-workflow-clarification.js', import.meta.url));
  const result = JSON.parse(execFileSync(process.execPath, [script], { encoding: 'utf8' }));
  assert.equal(result.scope, 'synthetic');
  assert.equal(result.cases.length, 8);
  assert.equal(result.cases.every((entry) => entry.passed === true), true);
  assert.doesNotMatch(JSON.stringify(result), /sample/u);
});
