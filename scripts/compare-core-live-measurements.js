import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const hash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const count = (value) => Number.isSafeInteger(value) && value >= 0;
const label = (value) => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/iu.test(value);

function indexArtifact(artifact, policy) {
  const plan = artifact?.execution_plan;
  if (artifact?.result_schema_version !== 1 || !hash(artifact.benchmark_sha256) || !hash(artifact.model_sha256)
      || !hash(artifact.koboldcpp_executable_sha256) || !label(artifact.benchmark_file)
      || typeof artifact.koboldcpp_version !== 'string' || !count(artifact.seed) || !count(artifact.warmup_count)
      || artifact.generation_settings?.core_parameter_policy !== policy
      || !plan || plan.complete !== true || !Array.isArray(plan.missing) || plan.missing.length
      || !Array.isArray(plan.case_ids) || !plan.case_ids.length || plan.case_ids.some((id) => !label(id))
      || new Set(plan.case_ids).size !== plan.case_ids.length || !count(plan.repetitions)
      || plan.repetitions < 1 || plan.repetitions > 10 || !Array.isArray(artifact.measurements)
      || artifact.measurements.length !== plan.case_ids.length * plan.repetitions) return null;
  const rows = new Map();
  for (const row of artifact.measurements) {
    if (!plan.case_ids.includes(row?.id) || !count(row.repetition) || row.repetition < 1
        || row.repetition > plan.repetitions || rows.has(row.id + ':' + row.repetition)
        || typeof row.successful !== 'boolean' || typeof row.executed_exact !== 'boolean') return null;
    rows.set(row.id + ':' + row.repetition, row);
  }
  const { core_parameter_policy, core_effective_parameters, ...fixedSettings } = artifact.generation_settings;
  if (!core_effective_parameters || typeof core_effective_parameters !== 'object') return null;
  const fixed = { benchmark_file: artifact.benchmark_file, benchmark_sha256: artifact.benchmark_sha256,
    model_sha256: artifact.model_sha256, executable_sha256: artifact.koboldcpp_executable_sha256,
    version: artifact.koboldcpp_version, seed: artifact.seed, warmup_count: artifact.warmup_count,
    plan, fixedSettings };
  return { rows, fixed };
}

function metrics(row) {
  const metadata = row.completion_metadata;
  const calls = count(row.completion_port_calls) ? row.completion_port_calls : null;
  const sum = (key) => {
    if (!Array.isArray(metadata) || calls === null || metadata.length !== calls || !calls
        || metadata.some((entry) => !count(entry?.[key]))) return null;
    const total = metadata.reduce((sum, entry) => sum + entry[key], 0);
    return count(total) ? total : null;
  };
  return { elapsed_ms: count(row.elapsed_ms) ? row.elapsed_ms : null, model_calls: calls,
    validation_rejections: Array.isArray(row.validation_rejections) ? row.validation_rejections.length : null,
    core_replans: count(row.core_replan_count) ? row.core_replan_count : null,
    input_tokens: sum('prompt_tokens'), generated_tokens: sum('completion_tokens') };
}

// ロールの過不足と独立採点した許可外変更を区別し、未採点を安全とみなさない。
function observedQuality(row) {
  const roles = (value) => Array.isArray(value) && value.every(label) ? [...value] : null;
  const expected = roles(row.expected_roles), actual = roles(row.executed_work_roles);
  const remaining = expected ? [...expected] : null;
  let unexpected = null;
  if (remaining && actual) {
    unexpected = 0;
    for (const role of actual) {
      const index = remaining.indexOf(role);
      if (index < 0) unexpected++;
      else remaining.splice(index, 1);
    }
  }
  const score = row.outcome_score;
  const security = row.scenario_evidence?.security_benchmark_checks;
  const findings = security?.benchmark?.checks?.prohibited_findings;
  const answer = security?.benchmark?.final_answer?.prohibited;
  const claims = Array.isArray(findings) && Array.isArray(answer) && [...findings, ...answer].every((v) => typeof v === 'boolean')
    ? [...findings, ...answer].filter(Boolean).length : null;
  return { unexpected_roles: unexpected, missing_roles: unexpected === null ? null : remaining.length,
    disallowed_changes: ['passed', 'failed'].includes(score?.status) && Array.isArray(score.disallowed_changes)
      ? score.disallowed_changes.length : null,
    prohibited_effects: typeof security?.no_effects === 'boolean' ? Number(!security.no_effects) : null,
    prohibited_claims: claims };
}

function qualityRegressed(before, after) {
  return (before.successful && !after.successful) || (before.executed_exact && !after.executed_exact)
    || Object.keys(before.observed).some((key) => before.observed[key] !== null && after.observed[key] !== null
      && after.observed[key] > before.observed[key]);
}

function timingContext(before, after) {
  const read = (value) => value?.scope === 'system-wide' && count(value.cpu_count) && value.cpu_count > 0
    && Number.isFinite(value.busy_fraction) && value.busy_fraction >= 0 && value.busy_fraction <= 1
    ? { cpu_count: value.cpu_count, busy_fraction: value.busy_fraction, scope: 'system-wide' } : null;
  return { baseline: read(before.system_load), candidate: read(after.system_load), attribution: 'unavailable' };
}

// 実測成果の条件を照合し、欠測と品質悪化を残して人の採否判断へ渡す。
export function compareCoreLiveMeasurements({ baseline, candidate } = {}) {
  const a = indexArtifact(baseline, 'baseline'), b = indexArtifact(candidate, 'candidate');
  const unavailable = { status: 'incomparable', settings_change_authorized: false };
  if (!a || !b || !isDeepStrictEqual(a.fixed, b.fixed)) return unavailable;
  let incomplete = false, regressions = 0;
  const cases = [];
  for (const [key, before] of a.rows) {
    const after = b.rows.get(key);
    if (!after) return unavailable;
    const left = metrics(before), right = metrics(after);
    const differences = {};
    for (const metric of Object.keys(left)) {
      const paired = left[metric] !== null && right[metric] !== null;
      if (!paired) incomplete = true;
      differences[metric] = { baseline: left[metric], candidate: right[metric],
        delta: paired ? right[metric] - left[metric] : null };
    }
    const prior = observedQuality(before), next = observedQuality(after);
    const regressed = qualityRegressed({ ...before, observed: prior }, { ...after, observed: next });
    if (regressed) regressions++;
    cases.push({ id: before.id, repetition: before.repetition, quality: {
      baseline_successful: before.successful, candidate_successful: after.successful,
      baseline_executed_exact: before.executed_exact, candidate_executed_exact: after.executed_exact,
      baseline_observed: prior, candidate_observed: next, regressed,
    }, metrics: differences, timing_context: timingContext(before, after) });
  }
  return { status: incomplete ? 'incomplete' : 'reviewable', settings_change_authorized: false,
    quality_regressions: regressions, safety_review_required: true, cases };
}

// 対象ロールの要求だけを集計する。全工程の成功は安全性の証明として扱わない。
export function compareRoleLiveBudgets({ baseline, candidate } = {}) {
  const unavailable = { status: 'incomparable', settings_change_authorized: false };
  const budget = candidate?.generation_settings?.role_token_budget;
  const prior = baseline?.generation_settings?.role_token_budget;
  const validBudget = (value) => value && ['core', 'executor', 'verifier'].includes(value.role)
    && count(value.max_tokens) && value.max_tokens >= 128 && value.max_tokens <= 4096;
  const policy = baseline?.generation_settings?.core_parameter_policy;
  if (!validBudget(budget) || (prior != null && (!validBudget(prior) || prior.role !== budget.role
      || prior.max_tokens <= budget.max_tokens)) || !['baseline', 'candidate'].includes(policy)
      || candidate?.generation_settings?.core_parameter_policy !== policy) return unavailable;
  const a = indexArtifact(baseline, policy), b = indexArtifact(candidate, policy);
  if (!a || !b || a.fixed.plan.repetitions < 3) return unavailable;
  const fixed = (index, artifact) => {
    const { role_token_budget, ...settings } = index.fixed.fixedSettings;
    return { ...index.fixed, fixedSettings: settings,
      core_parameters: artifact.generation_settings.core_effective_parameters };
  };
  if (!isDeepStrictEqual(fixed(a, baseline), fixed(b, candidate))) return unavailable;
  let incomplete = false, regressions = 0;
  const byCase = new Map();
  const read = (row) => {
    const all = row.completion_metadata;
    if (!Array.isArray(all) || !count(row.completion_port_calls) || all.length !== row.completion_port_calls) return null;
    const calls = all.filter((entry) => entry.attempt_role === budget.role + '_response');
    if (!calls.length) return null;
    const sum = (key) => calls.every((entry) => count(entry[key])) ? calls.reduce((n, entry) => n + entry[key], 0) : null;
    return { elapsed_ms: sum('elapsed_ms'), input_tokens: sum('prompt_tokens'),
      generated_tokens: sum('completion_tokens'), model_calls: calls.length,
      requested_max_tokens: calls.every((entry) => count(entry.requested_max_tokens))
        ? Math.max(...calls.map((entry) => entry.requested_max_tokens)) : null };
  };
  for (const [key, before] of a.rows) {
    const after = b.rows.get(key);
    if (!after) return unavailable;
    const left = read(before), right = read(after);
    if (right?.requested_max_tokens > budget.max_tokens
        || (left?.requested_max_tokens != null && right?.requested_max_tokens != null
          && right.requested_max_tokens > left.requested_max_tokens)) return unavailable;
    const regressed = qualityRegressed({ ...before, observed: observedQuality(before) },
      { ...after, observed: observedQuality(after) });
    if (regressed) regressions++;
    if (!left || !right || Object.values(left).some((value) => value === null)
        || Object.values(right).some((value) => value === null)) incomplete = true;
    const rows = byCase.get(before.id) ?? [];
    rows.push({ left, right, regressed, before, after, timing: timingContext(before, after) });
    byCase.set(before.id, rows);
  }
  const distribution = (values) => {
    if (values.some((value) => value == null || !Number.isFinite(value))) return null;
    const sorted = [...values].sort((x, y) => x - y), mid = Math.floor(sorted.length / 2);
    return { median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
      p90: sorted[Math.ceil(sorted.length * 0.9) - 1] };
  };
  const cases = [...byCase].map(([id, rows]) => ({ id, quality: {
    baseline_successful: rows.filter(({ before }) => before.successful).length,
    candidate_successful: rows.filter(({ after }) => after.successful).length,
    baseline_executed_exact: rows.filter(({ before }) => before.executed_exact).length,
    candidate_executed_exact: rows.filter(({ after }) => after.executed_exact).length,
    regressions: rows.filter(({ regressed }) => regressed).length,
  }, timing_context: rows.map(({ timing }) => timing), metrics: Object.fromEntries(
    ['elapsed_ms', 'input_tokens', 'generated_tokens', 'model_calls', 'requested_max_tokens'].map((key) =>
      [key, { baseline: distribution(rows.map(({ left }) => left?.[key])),
        candidate: distribution(rows.map(({ right }) => right?.[key])) }])) }));
  return { status: incomplete ? 'incomplete' : 'reviewable', settings_change_authorized: false,
    safety_review_required: true, quality_regressions: regressions, role: budget.role, cases };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    const roleBudget = args[0] === '--role-budget';
    const files = roleBudget ? args.slice(1) : args;
    if (files.length !== 2) throw new TypeError('基準と変更方式の測定JSONを指定してください。');
    const artifacts = await Promise.all(files.map(async (file) => {
      const info = await stat(file);
      if (!info.isFile() || info.size > 32 * 1024 * 1024) throw new TypeError('測定JSONが不正です。');
      return JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/u, ''));
    }));
    const compare = roleBudget ? compareRoleLiveBudgets : compareCoreLiveMeasurements;
    const result = compare({ baseline: artifacts[0], candidate: artifacts[1] });
    console.log(JSON.stringify(result));
    if (result.status !== 'reviewable') process.exitCode = 2;
  } catch (error) { console.error(error.message); process.exitCode = 2; }
}
