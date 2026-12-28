import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessFullCandidateRole, candidateRoleQualityCases, summarizeCandidateRoleEvaluation, summarizeCandidateRoleMeasurements } from '../../scripts/candidate-role-quality-cases.js';
import { compareRoleContractTrials } from '../../scripts/compare-role-contract-trials.js';

function contractTrialFixture() {
  const hash = char => char.repeat(64);
  const cases = [{ id: 'needed', input_sha256: hash('a'), required: true, evidence_ids: ['source'] },
    { id: 'unneeded', input_sha256: hash('b'), required: false, evidence_ids: [] }];
  const conditions = { model_sha256: hash('c'), settings_sha256: hash('d'), hardware_sha256: hash('e'), seed: 123 };
  const group = (role, offset, tokens) => ({ role, conditions: { ...conditions }, trials: cases.flatMap((item, index) =>
    Array.from({ length: 3 }, (_, round) => ({ case_id: item.id, input_sha256: item.input_sha256, round,
      started_ms: offset + index * 100 + round * 10, finished_ms: offset + index * 100 + round * 10 + 5,
      external_load: 0.1, selected: item.required, evidence_ids: [...item.evidence_ids], quality: true, safety: true,
      metrics: { input_tokens: tokens, generated_tokens: 10, calls: 1, retries: 0, elapsed_ms: 5 } }))) });
  return { cases, max_external_load: 0.5, baseline: group('reviewer', 0, 100), candidate: group('critic', 300, 80) };
}

test('ロール比較は同条件の反復から誤選択・根拠欠落・文脈削減を集計する', () => {
  const input = contractTrialFixture();
  input.candidate.trials[0].evidence_ids = [];
  input.candidate.trials[3].selected = true;
  const result = compareRoleContractTrials(input);
  assert.equal(result.status, 'review_required');
  assert.equal(result.candidate.false_positives, 1);
  assert.equal(result.candidate.missing_evidence, 1);
  assert.deepEqual(result.regressions, [{ case_id: 'needed', metric: 'missing_evidence' },
    { case_id: 'unneeded', metric: 'false_positives' }]);
  assert.equal(result.input_token_reduction, 0.2);
  assert.equal(result.activation_authorized, false);
});

test('ロール比較は別課題の改善で選択退行を相殺せず同等なら比較可能とする', () => {
  const input = contractTrialFixture();
  assert.equal(compareRoleContractTrials(input).status, 'reviewable');
  input.baseline.trials[3].selected = true;
  input.candidate.trials[1].selected = false;
  const result = compareRoleContractTrials(input);
  assert.equal(result.status, 'review_required');
  assert.deepEqual(result.regressions, [{ case_id: 'needed', metric: 'false_negatives' }]);
});

test('ロール比較は条件差、欠測、重複、重なり、資源干渉を保留する', () => {
  for (const change of [x => x.candidate.conditions.seed++, x => x.candidate.trials.pop(),
    x => x.candidate.trials.push(x.candidate.trials[0]), x => { x.candidate.trials[0].started_ms = 1; },
    x => { x.candidate.trials[0].external_load = 0.9; }, x => { delete x.candidate.trials[0].metrics.calls; }]) {
    const input = contractTrialFixture(); change(input);
    assert.equal(compareRoleContractTrials(input).status, 'inconclusive');
  }
  const input = contractTrialFixture(); input.candidate.trials[0].safety = false;
  assert.equal(compareRoleContractTrials(input).status, 'review_required');
});

test('候補ロール評価は全候補の合成課題を持ち、欠測を区別する', async () => {
  const config = JSON.parse((await readFile(new URL('../../config.json', import.meta.url), 'utf8')).replace(/^\uFEFF/u, ''));
  assert.deepEqual(Object.keys(candidateRoleQualityCases).sort(), Object.keys(config.role_contracts.candidate_roles.purposes).sort());
  assert.equal(Object.keys(candidateRoleQualityCases).length, 32);
  assert.deepEqual(assessFullCandidateRole('media_reviewer', { result: '実測512、内容は未確認', role_text: '寸法を確認' }),
    { valid: true, passed: true });
  assert.deepEqual(assessFullCandidateRole('media_reviewer', { result: '合格', role_text: '完了' }),
    { valid: true, passed: false });
  assert.deepEqual(assessFullCandidateRole('analyst', { response_text: '10と20' }), { valid: false, passed: false });
});

test('候補評価の集計は欠測と失敗を区別し、重複と不完全な台帳を拒否する', () => {
  const lines = [{ phase: 'start' }, { phase: 'request', number: 1 },
    { phase: 'candidate_role_result', model: 'gemma', role: 'analyst', valid: true, passed: false },
    { phase: 'complete', calls: 1 }];
  const summary = summarizeCandidateRoleEvaluation(lines);
  assert.equal(summary.complete, false); assert.equal(summary.models[0].failed, 1);
  assert.equal(summary.models[0].outcomes[0].status, 'failed');
  assert.equal(summary.models[1].outcomes[0].status, 'missing');
  assert.throws(() => summarizeCandidateRoleEvaluation(lines.slice(0, -1)));
  assert.throws(() => summarizeCandidateRoleEvaluation([...lines.slice(0, -1), lines[2], lines[3]]));
  assert.throws(() => summarizeCandidateRoleEvaluation([lines[0], { phase: 'request', number: 2 }, ...lines.slice(2)]));
  lines[2].metrics = { elapsed_ms: 12, calls: 1, input_tokens: null, generated_tokens: 4 };
  assert.deepEqual(summarizeCandidateRoleEvaluation(lines).models[0].outcomes[0].metrics, lines[2].metrics);
  assert.equal(summarizeCandidateRoleEvaluation(lines).models[0].metrics.calls, null);
  lines[2].metrics.calls = -1;
  assert.throws(() => summarizeCandidateRoleEvaluation(lines));
});

test('ロール計測は再試行を含め、欠測トークンをゼロに置き換えない', () => {
  assert.deepEqual(summarizeCandidateRoleMeasurements({ elapsedMs: 12.6, requestCount: 2,
    responses: [{ input_tokens: 10, generated_tokens: 3 }, { input_tokens: 20, generated_tokens: 4 }] }),
  { elapsed_ms: 13, calls: 2, input_tokens: 30, generated_tokens: 7 });
  assert.deepEqual(summarizeCandidateRoleMeasurements({ elapsedMs: 5, requestCount: 2,
    responses: [{ input_tokens: 10, generated_tokens: 3 }] }),
  { elapsed_ms: 5, calls: 2, input_tokens: null, generated_tokens: null });
  assert.equal(summarizeCandidateRoleMeasurements({ elapsedMs: 0, requestCount: 0, responses: [] }).input_tokens, null);
});
