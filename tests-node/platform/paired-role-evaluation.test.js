import test from 'node:test';
import { summarizeRemainingRolePairs } from '../../scripts/summarize-remaining-role-pairs.js';

test('残候補の途中記録を完了した対と区別し重複を拒否する', () => {
  const start = { phase: 'start', limit: 6 };
  const pair = { phase: 'paired_role', model: 'gemma', role: 'editor', round: 0, variant: 'baseline', valid: true, passed: false };
  const result = summarizeRemainingRolePairs([start, { phase: 'request', number: 1 }, { phase: 'response', number: 1 }, pair]);
  assert.equal(result.complete, false);
  assert.equal(result.completed_pairs, 0);
  assert.throws(() => summarizeRemainingRolePairs([start, pair, pair]));
});
import assert from 'node:assert/strict';
import { summarizeRoleCaseRepetitions } from '../../scripts/summarize-renewed-role-pairs.js';

test('正負課題の反復比較は同じ実行の有効な両側だけを集計する', () => {
  const row = (case_kind, round, variant, valid = true) => ({ phase: 'paired_role', model: 'gemma',
    role: 'creator', case_kind, round, variant, valid, passed: valid, metrics: { elapsed_ms: 10, calls: 1,
      input_tokens: 20, generated_tokens: 30 } });
  const lines = [];
  for (const kind of ['positive', 'negative']) for (const round of [0, 1, 2]) {
    for (const variant of ['baseline', 'candidate']) lines.push(row(kind, round, variant));
  }
  const group = summarizeRoleCaseRepetitions([{ name: 'test', lines }], ['creator']).groups[0];
  assert.equal(group.complete, true);
  assert.equal(group.cases.negative.candidate.passed, 3);
  const partial = summarizeRoleCaseRepetitions([{ name: 'a', lines: lines.slice(0, -1) },
    { name: 'b', lines: [lines.at(-1)] }], ['creator']).groups[0];
  assert.equal(partial.complete, false);
  assert.equal(partial.cases.negative.valid_pairs, 2);
  assert.throws(() => summarizeRoleCaseRepetitions([{ name: 'a', lines: [...lines, lines[0]] }], ['creator']));
});
import { summarizePairedRoles } from '../../scripts/summarize-paired-role-evaluation.js';
import { summarizeRenewedRolePairs } from '../../scripts/summarize-renewed-role-pairs.js';

function fixture() {
  const lines = [{ phase: 'start', limit: 54 }];
  let number = 0;
  for (const model of ['gemma', 'qwen', 'huihui']) for (let round = 0; round < 3; round++) {
    for (const role of ['analyst', 'tester', 'media_reviewer']) {
      for (const variant of (round % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'])) {
        lines.push({ phase: 'request', number: ++number });
        lines.push({ phase: 'paired_role', model, round, role, variant, valid: true, passed: variant === 'candidate',
          metrics: { elapsed_ms: round + 1, calls: 1, input_tokens: 10, generated_tokens: 20 } });
      }
    }
  }
  return [...lines, { phase: 'complete', calls: number }];
}

test('対比較は条件別の成功数と中央値をまとめる', () => {
  const report = summarizePairedRoles(fixture());
  assert.equal(report.calls, 54);
  assert.equal(report.groups.length, 9);
  assert.equal(report.groups[0].baseline.passed, 0);
  assert.equal(report.groups[0].candidate.passed, 3);
  assert.equal(report.groups[0].candidate.metrics.elapsed_ms, 2);
});

test('欠測、重複、無効な成功は対比較から拒否する', () => {
  const missing = fixture(); missing.splice(2, 1);
  assert.throws(() => summarizePairedRoles(missing));
  const duplicate = fixture(); duplicate[4] = duplicate[2];
  assert.throws(() => summarizePairedRoles(duplicate));
  const invalid = fixture(); invalid[2].passed = true; invalid[2].valid = false;
  assert.throws(() => summarizePairedRoles(invalid));
});

test('再評価は同じ実行の両側だけを対応付け無効な組を残す', () => {
  const row = (variant, valid, passed) => ({ phase: 'paired_role', model: 'm', role: 'r', round: 0, variant, valid, passed });
  const report = summarizeRenewedRolePairs([
    { name: 'first', lines: [row('baseline', true, true), row('candidate', true, false)] },
    { name: 'retry', lines: [row('baseline', true, false), row('candidate', false, false)] }
  ]);
  assert.equal(report.pairs, 1); assert.equal(report.valid_pairs, 0);
  assert.equal(report.roles.r.failures.length, 1);
  assert.throws(() => summarizeRenewedRolePairs([{ name: 'bad', lines: [row('baseline', true, true), row('baseline', true, true)] }]));
});
