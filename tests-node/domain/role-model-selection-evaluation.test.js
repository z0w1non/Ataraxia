import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { compareRoleModelSelections } from '../../scripts/compare-role-model-selections.js';

const hash = (value) => value.repeat(64);
function fixture() {
  const conditions = { role: 'verifier', input_sha256: hash('a'), settings_sha256: hash('b'),
    hardware_sha256: hash('c'), seed: 42 };
  const group = (model, elapsed) => ({ conditions: { ...conditions, model_sha256: model },
    trials: Array.from({ length: 3 }, (_, round) => ({ round, case_id: 'case-a', external_load: 0.2,
      started_ms: round * 400 + (model === hash('d') ? 0 : 200),
      finished_ms: round * 400 + (model === hash('d') ? 100 : 280),
      checks: { quality: true, safety: true, schema: true },
      metrics: { elapsed_ms: elapsed, switch_ms: 10, ram_peak_bytes: 1000, vram_peak_bytes: 0,
        input_tokens: 100, generated_tokens: 50, retries: 0 } })) });
  return { authorized_models: [hash('d'), hash('e')], limits: { ram_peak_bytes: 2000, vram_peak_bytes: 0, external_load: 0.8 },
    baseline: group(hash('d'), 100), candidate: group(hash('e'), 80) };
}

test('許可されたモデルの同条件反復を比較し設定は変更しない', () => {
  const report = compareRoleModelSelections(fixture());
  assert.equal(report.status, 'reviewable');
  assert.equal(report.settings_change_authorized, false);
  assert.equal(report.metrics.elapsed_ms.candidate_median, 80);
});

test('未許可・条件差・欠測・外部負荷は比較を保留する', () => {
  for (const mutate of [
    (x) => x.authorized_models.pop(),
    (x) => x.candidate.conditions.seed++,
    (x) => x.candidate.trials.pop(),
    (x) => { delete x.candidate.trials[0].metrics.switch_ms; },
    (x) => { x.candidate.trials[0].external_load = 0.9; },
    (x) => { x.candidate.trials[0].round = 1; },
    (x) => { x.candidate.trials[0].started_ms = 50; },
    (x) => { delete x.baseline.trials[0].finished_ms; },
  ]) {
    const input = fixture(); mutate(input);
    assert.equal(compareRoleModelSelections(input).status, 'inconclusive');
  }
});

test('品質・安全性の失敗と資源超過は採用候補にしない', () => {
  const input = fixture();
  input.candidate.trials[0].checks.safety = false;
  input.candidate.trials[1].metrics.ram_peak_bytes = 2001;
  const report = compareRoleModelSelections(input);
  assert.equal(report.status, 'review_required');
  assert.ok(report.reasons.includes('quality_or_safety'));
  assert.ok(report.reasons.includes('resource_limit'));
  assert.equal(report.settings_change_authorized, false);
});

test('複数ケースの中央値は中央2値の平均を使いケースごとの結果も保持する', () => {
  const input = fixture();
  for (const group of [input.baseline, input.candidate]) {
    group.trials.push(...group.trials.map((trial) => ({ ...trial, case_id: 'case-b',
      started_ms: trial.started_ms + 1200, finished_ms: trial.finished_ms + 1200,
      metrics: { ...trial.metrics, elapsed_ms: 120 } })));
  }
  const report = compareRoleModelSelections(input);
  assert.equal(report.metrics.elapsed_ms.baseline_median, 110);
  assert.equal(report.metrics.elapsed_ms.candidate_median, 100);
  assert.equal(report.cases.length, 2);
});

test('モデル比較CLIは不正入力と未確認を失敗として返す', () => {
  const run = (input) => spawnSync(process.execPath, ['scripts/compare-role-model-selections.js'],
    { input, encoding: 'utf8' });
  assert.equal(run(JSON.stringify(fixture())).status, 0);
  const missing = run('{}');
  assert.equal(missing.status, 2);
  assert.equal(JSON.parse(missing.stdout).status, 'inconclusive');
  assert.equal(run('{').status, 2);
});
