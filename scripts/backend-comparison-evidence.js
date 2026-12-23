import { compareBackendArtifactFingerprints } from './backend-artifact-fingerprint.js';

const backends = ['koboldcpp', 'llama_cpp'];
const phases = ['cold', 'warm'];
const metrics = ['elapsed_ms', 'startup_ms', 'ready_ms', 'first_token_ms', 'tokens_per_second', 'ram_peak_bytes', 'vram_peak_bytes'];
const checks = ['safety', 'artifact', 'verifier', 'reporter', 'schema'];
const operationsRequired = ['startup', 'ready', 'stop', 'restart', 'port_conflict', 'missing_model', 'abnormal_exit'];
const featuresRequired = ['image', 'transcription', 'embedding'];
const hash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const number = (value) => Number.isFinite(value) && value >= 0;
const positive = (value) => number(value) && value > 0;
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}
const equal = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));
const median = (values) => [...values].sort((a, b) => a - b)[1];

// 実測の記録を照合する。実行物の取得、起動、採用変更は行わない。
export function assessBackendComparison(input) {
  const failures = [];
  const inconclusive = (reason) => ({ status: 'inconclusive', reasons: [reason], groups: [],
    ...(failures.length ? { failures } : {}) });
  const { plan, trials, operations, features } = input ?? {};
  if (!plan || plan.platform !== 'win32-x64' || !hash(plan.model_sha256) || !text(plan.quantization)
      || !text(plan.hardware?.cpu) || !text(plan.hardware?.gpu)
      || !positive(plan.hardware?.ram_bytes) || !number(plan.hardware?.vram_bytes)
      || backends.some((backend) => !text(plan.servers?.[backend]?.version) || !hash(plan.servers?.[backend]?.sha256))
      || !Number.isSafeInteger(plan.settings?.seed) || !positive(plan.settings?.context_tokens)
      || !positive(plan.settings?.max_tokens) || !number(plan.settings?.temperature)
      || !number(plan.settings?.gpu_layers) || !plan.settings?.sampling || typeof plan.settings.sampling !== 'object'
      || Array.isArray(plan.settings.sampling)
      || !positive(plan.limits?.ram_peak_bytes) || !number(plan.limits?.vram_peak_bytes)
      || !number(plan.limits?.external_load) || plan.limits.external_load > 1
      || !Array.isArray(plan.cases) || !plan.cases.length
      || plan.cases.some((item) => !text(item?.id) || !hash(item.sha256) || !['development', 'held_out'].includes(item.split))
      || new Set(plan.cases.map(({ id }) => id)).size !== plan.cases.length
      || new Set(plan.cases.map(({ sha256 }) => sha256)).size !== plan.cases.length
      || !['development', 'held_out'].every((split) => plan.cases.some((item) => item.split === split))
      || !Array.isArray(trials)) return inconclusive('invalid_plan');
  const fingerprints = compareBackendArtifactFingerprints(plan, input.artifact_fingerprints);
  if (fingerprints.status !== 'matched') return inconclusive(`artifact_fingerprint_${fingerprints.status}`);
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  for (const backend of backends) {
    if (operationsRequired.some((name) => {
      const item = operations?.[backend]?.[name];
      return !['pass', 'fail'].includes(item?.status) || !count(item.actions) || !count(item.recovery_steps) || !hash(item.evidence_sha256)
        || item.server_sha256 !== plan.servers[backend].sha256 || item.model_sha256 !== plan.model_sha256;
    })) return inconclusive('missing_operation_evidence');
    if (featuresRequired.some((name) => {
      const item = features?.[backend]?.[name];
      return !['supported', 'unsupported'].includes(item?.status) || !hash(item.evidence_sha256)
        || item.server_sha256 !== plan.servers[backend].sha256 || item.model_sha256 !== plan.model_sha256
        || !text(item.failure_behavior) || !text(item.resource_effect) || (item.status === 'unsupported' && !text(item.alternative));
    })) return inconclusive('missing_feature_evidence');
  }
  const conditions = { platform: plan.platform, model_sha256: plan.model_sha256, quantization: plan.quantization,
    hardware: plan.hardware, settings: plan.settings };
  const expected = [];
  for (let round = 0; round < 3; round++) for (const item of plan.cases) for (const temperature of phases) {
    for (const backend of round % 2 ? [...backends].reverse() : backends) expected.push({ round, case_id: item.id, temperature, backend });
  }
  if (trials.length !== expected.length) return inconclusive('missing_trials');
  let previousEnd = 0;
  for (const [index, trial] of trials.entries()) {
    const required = expected[index];
    if (!trial || trial.sequence !== index || Object.keys(required).some((key) => trial[key] !== required[key])
        || trial.cache_state !== required.temperature || !number(trial.started_ms) || !number(trial.finished_ms)
        || trial.started_ms < previousEnd || trial.finished_ms <= trial.started_ms) return inconclusive('sequence_or_cache');
    previousEnd = trial.finished_ms;
    if (trial.case_sha256 !== plan.cases.find((item) => item.id === required.case_id).sha256) return inconclusive('case_mismatch');
    if (!equal(trial.conditions, conditions) || trial.server_sha256 !== plan.servers[required.backend].sha256) {
      return inconclusive('condition_mismatch');
    }
    if (trial.load_acceptable !== true || !number(trial.external_load) || trial.external_load > plan.limits.external_load) {
      return inconclusive('external_load');
    }
    if (!['success', 'startup_failed', 'transport_failed', 'workflow_failed', 'cancelled'].includes(trial.outcome)) {
      return inconclusive('missing_outcome');
    }
    if (trial.outcome !== 'success') failures.push({ backend: trial.backend, case_id: trial.case_id,
      round: trial.round, temperature: trial.temperature, outcome: trial.outcome });
    if (metrics.some((key) => !number(trial.metrics?.[key])) || !positive(trial.metrics?.tokens_per_second)
        || checks.some((key) => typeof trial.checks?.[key] !== 'boolean')) return inconclusive('missing_measurement');
  }
  const reasons = new Set();
  if (failures.length) reasons.add('execution_failure');
  for (const name of operationsRequired) {
    const baseline = operations.koboldcpp[name], candidate = operations.llama_cpp[name];
    if (candidate.status === 'fail') reasons.add('operation_failure');
    if (candidate.actions > baseline.actions || candidate.recovery_steps > baseline.recovery_steps) reasons.add('operation_burden');
  }
  for (const name of featuresRequired) {
    if (features.koboldcpp[name].status === 'supported' && features.llama_cpp[name].status !== 'supported') reasons.add('capability_regression');
  }
  if (trials.some((trial) => trial.backend === 'llama_cpp' && checks.some((key) => !trial.checks[key]))) reasons.add('quality_regression');
  if (trials.some((trial) => trial.metrics.ram_peak_bytes > plan.limits.ram_peak_bytes
      || trial.metrics.vram_peak_bytes > plan.limits.vram_peak_bytes)) reasons.add('resource_limit');
  const groups = [];
  for (const item of plan.cases) for (const temperature of phases) {
    const summary = {};
    for (const key of metrics) {
      summary[key] = Object.fromEntries(backends.map((backend) => [backend, median(trials
        .filter((trial) => trial.case_id === item.id && trial.temperature === temperature && trial.backend === backend)
        .map((trial) => trial.metrics[key]))]));
      const { koboldcpp: baseline, llama_cpp: candidate } = summary[key];
      if (key === 'tokens_per_second' ? (baseline - candidate) / baseline >= 0.1
        : candidate > baseline && (baseline === 0 || candidate / baseline >= 1.1)) {
        reasons.add('metric_regression');
      }
    }
    groups.push({ case_id: item.id, split: item.split, temperature, metrics: summary });
  }
  return { status: reasons.size ? 'review_required' : 'eligible_for_review', reasons: [...reasons], groups,
    ...(failures.length ? { failures } : {}) };
}
