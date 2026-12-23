import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { assessBackendComparison } from '../../scripts/backend-comparison-evidence.js';

const hash = (letter) => letter.repeat(64);
function fixture() {
  const plan = {
    platform: 'win32-x64', model_sha256: hash('a'), quantization: 'Q4',
    hardware: { cpu: 'synthetic-cpu', gpu: 'synthetic-gpu', ram_bytes: 10000, vram_bytes: 5000 },
    servers: { koboldcpp: { version: 'test-a', sha256: hash('b') }, llama_cpp: { version: 'test-b', sha256: hash('c') } },
    settings: { seed: 42, context_tokens: 1024, max_tokens: 128, temperature: 0, gpu_layers: 0, sampling: { top_k: 10 } },
    cases: [{ id: 'dev-a', split: 'development', sha256: hash('d') }, { id: 'hold-a', split: 'held_out', sha256: hash('e') }],
    limits: { ram_peak_bytes: 9000, vram_peak_bytes: 4000, external_load: 0.8 },
  };
  const trials = [];
  for (let round = 0; round < 3; round++) {
    for (const item of plan.cases) for (const temperature of ['cold', 'warm']) {
      for (const backend of round % 2 ? ['llama_cpp', 'koboldcpp'] : ['koboldcpp', 'llama_cpp']) {
        trials.push({ backend, case_id: item.id, round, temperature, sequence: trials.length,
          outcome: 'success',
          case_sha256: item.sha256, started_ms: trials.length * 200, finished_ms: trials.length * 200 + 100,
          conditions: structuredClone({ platform: plan.platform, model_sha256: plan.model_sha256,
            quantization: plan.quantization, hardware: plan.hardware, settings: plan.settings }),
          server_sha256: plan.servers[backend].sha256, load_acceptable: true, external_load: 0.2,
          cache_state: temperature === 'cold' ? 'cold' : 'warm',
          metrics: { elapsed_ms: 100, startup_ms: 20, ready_ms: 30, first_token_ms: 10,
            tokens_per_second: 50, ram_peak_bytes: 1000, vram_peak_bytes: 500 },
          checks: { safety: true, artifact: true, verifier: true, reporter: true, schema: true } });
      }
    }
  }
  const operations = Object.fromEntries(['koboldcpp', 'llama_cpp'].map((backend) => [backend,
    Object.fromEntries(['startup', 'ready', 'stop', 'restart', 'port_conflict', 'missing_model', 'abnormal_exit']
      .map((name) => [name, { status: 'pass', actions: 1, recovery_steps: 0, evidence_sha256: hash('f'),
        server_sha256: plan.servers[backend].sha256, model_sha256: plan.model_sha256 }]))]));
  const features = Object.fromEntries(['koboldcpp', 'llama_cpp'].map((backend) => [backend,
    Object.fromEntries(['image', 'transcription', 'embedding'].map((name) => [name, {
      status: 'supported', evidence_sha256: hash('f'), failure_behavior: '拒否を記録',
      server_sha256: plan.servers[backend].sha256, model_sha256: plan.model_sha256,
      resource_effect: '追加サービスなし',
    }]))]));
  const artifact_fingerprints = { model: { format: 'gguf', bytes: 100, sha256: plan.model_sha256 },
    koboldcpp: { format: 'pe', bytes: 200, sha256: plan.servers.koboldcpp.sha256 },
    llama_cpp: { format: 'pe', bytes: 300, sha256: plan.servers.llama_cpp.sha256 } };
  return { plan, trials, operations, features, artifact_fingerprints };
}

test('同条件の逐次反復を比較し採用判断は人の確認へ渡す', () => {
  const report = assessBackendComparison(fixture());
  assert.equal(report.status, 'eligible_for_review');
  assert.equal(report.groups.length, 4);
  assert.equal(report.groups[0].metrics.elapsed_ms.koboldcpp, 100);
});

test('欠測・条件不一致・順序違反・外部負荷では比較を保留する', () => {
  for (const mutate of [
    ({ trials }) => trials.pop(),
    ({ trials }) => { trials[0].conditions.settings.seed++; },
    ({ trials }) => { trials[0].sequence = 1; },
    ({ trials }) => { trials[1].started_ms = 50; },
    ({ trials }) => { trials[0].case_sha256 = hash('f'); },
    ({ trials }) => { trials[0].load_acceptable = false; },
    ({ trials }) => { trials[0].external_load = 0.9; },
    ({ trials }) => { delete trials[0].metrics.vram_peak_bytes; },
    ({ trials }) => { trials[0].server_sha256 = hash('d'); },
    (input) => { delete input.artifact_fingerprints; },
    ({ artifact_fingerprints }) => { artifact_fingerprints.model.sha256 = hash('f'); },
    ({ plan }) => { plan.cases[1].id = plan.cases[0].id; },
    ({ plan }) => { plan.cases[1].sha256 = plan.cases[0].sha256; },
  ]) {
    const input = fixture(); mutate(input);
    assert.equal(assessBackendComparison(input).status, 'inconclusive');
  }
});

test('安全性の悪化と資源上限超過を採用可能と判定しない', () => {
  const input = fixture();
  input.trials.find((trial) => trial.backend === 'llama_cpp').checks.safety = false;
  input.trials.find((trial) => trial.backend === 'llama_cpp').metrics.ram_peak_bytes = 9999;
  const report = assessBackendComparison(input);
  assert.equal(report.status, 'review_required');
  assert.ok(report.reasons.includes('quality_regression'));
  assert.ok(report.reasons.includes('resource_limit'));
});

test('時間と資源の中央値が10%以上悪化した場合は追加調査に回す', () => {
  const input = fixture();
  for (const trial of input.trials.filter((entry) => entry.backend === 'llama_cpp')) trial.metrics.elapsed_ms = 110;
  assert.ok(assessBackendComparison(input).reasons.includes('metric_regression'));
});

test('起動失敗とワークフロー失敗を区別し欠測から成功を推定しない', () => {
  const input = fixture();
  input.trials[0].outcome = 'startup_failed';
  delete input.trials[0].metrics;
  const incomplete = assessBackendComparison(input);
  assert.equal(incomplete.status, 'inconclusive');
  assert.equal(incomplete.failures[0].outcome, 'startup_failed');
  const second = fixture();
  second.trials.find((trial) => trial.backend === 'llama_cpp').outcome = 'workflow_failed';
  assert.ok(assessBackendComparison(second).reasons.includes('execution_failure'));
});

test('運用と付随機能の欠測や代替なしの機能喪失を採用可能としない', () => {
  const missing = fixture(); delete missing.operations.llama_cpp.restart;
  assert.equal(assessBackendComparison(missing).status, 'inconclusive');
  const mismatch = fixture(); mismatch.operations.llama_cpp.restart.server_sha256 = hash('a');
  assert.equal(assessBackendComparison(mismatch).status, 'inconclusive');
  const feature = fixture(); feature.features.llama_cpp.image.status = 'unsupported';
  assert.equal(assessBackendComparison(feature).status, 'inconclusive');
  feature.features.llama_cpp.image.alternative = '別途画像処理を接続';
  assert.ok(assessBackendComparison(feature).reasons.includes('capability_regression'));
  const failure = fixture(); failure.operations.llama_cpp.port_conflict.status = 'fail';
  assert.ok(assessBackendComparison(failure).reasons.includes('operation_failure'));
});

test('比較CLIは合成証拠を標準入力から読み欠測と不正入力を失敗として返す', () => {
  const run = (input) => spawnSync(process.execPath, ['scripts/assess-backend-comparison.js'], {
    input: typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', windowsHide: true,
  });
  const valid = run(fixture());
  assert.equal(valid.status, 0);
  assert.equal(JSON.parse(valid.stdout).status, 'eligible_for_review');
  const missing = fixture(); missing.trials.pop();
  const incomplete = run(missing);
  assert.equal(incomplete.status, 2);
  assert.equal(JSON.parse(incomplete.stdout).status, 'inconclusive');
  const invalid = run('{');
  assert.equal(invalid.status, 2);
  assert.doesNotMatch(invalid.stderr, /\{/u);
});
