import { isFinalAnswerRole } from './workflow-model.js';

const metricNames = ['raw_exact', 'normalized_exact', 'executed_exact', 'workflow_complete', 'answer_valid', 'successful'];
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isHash = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/u.test(value);
const internalRoles = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter', 'charactor', 'answer']);
const isRoleList = (value) => Array.isArray(value) && value.every((role) => typeof role === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(role));
const sameList = (left, right) => left.length === right.length && left.every((value, index) => value === right[index]);

function consistentAttempt(item) {
  if (![item.expected_roles, item.raw_proposal_roles, item.normalized_roles, item.executed_roles, item.executed_work_roles].every(isRoleList)
      || !Array.isArray(item.role_results) || typeof item.response_text !== 'string'
      || typeof item.workflow_reported_complete !== 'boolean' || typeof item.reporter_evidence !== 'boolean'
      || (item.error_code !== undefined && (typeof item.error_code !== 'string' || !/^[A-Z0-9_-]{1,64}$/u.test(item.error_code)))
      || !(item.answer_valid === null || typeof item.answer_valid === 'boolean')
      || !['raw_exact', 'normalized_exact', 'executed_exact', 'workflow_complete', 'successful'].every((name) => typeof item[name] === 'boolean')) return false;
  const work = item.executed_roles.filter((role) => !internalRoles.has(role));
  const reporter = item.role_results.at(-1);
  const reporterEvidence = isFinalAnswerRole(item.executed_roles.at(-1)) && reporter?.role === item.executed_roles.at(-1)
    && typeof reporter.result?.response_text === 'string' && reporter.result.response_text.trim().length > 0
    && reporter.result.response_text === item.response_text;
  const raw = sameList(item.raw_proposal_roles, item.expected_roles);
  const normalized = sameList(item.normalized_roles, item.expected_roles);
  const executed = sameList(work, item.expected_roles);
  const complete = item.workflow_reported_complete && reporterEvidence;
  return sameList(work, item.executed_work_roles) && item.raw_exact === raw && item.normalized_exact === normalized
    && item.executed_exact === executed && item.reporter_evidence === reporterEvidence && item.workflow_complete === complete
    && item.successful === (raw && normalized && executed && complete && item.answer_valid !== false && item.error_code === undefined);
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (isRecord(value)) return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}

// 同一条件の反復と異なるケースを区別し、証拠不足を成功件数に含めない。
export function aggregateCoreMeasurements(inputs) {
  if (!Array.isArray(inputs)) throw new TypeError('Measurement reports must be an array.');
  const groups = new Map(), excluded = [], reportAudits = [], sources = new Set();
  for (const { source, report } of inputs) {
    if (typeof source !== 'string' || !source || sources.has(source)) throw new TypeError('Report sources must be unique.');
    sources.add(source);
    const exclude = (reason) => excluded.push({ source, reason });
    if (!isRecord(report) || report.result_schema_version !== 1) { exclude('unsupported-schema'); continue; }
    if (![report.model_sha256, report.benchmark_sha256, report.koboldcpp_executable_sha256].every(isHash)
        || !Number.isSafeInteger(report.seed) || !isRecord(report.generation_settings)
        || !isRecord(report.execution_plan) || !Array.isArray(report.execution_plan.case_ids)
        || report.execution_plan.case_ids.length === 0
        || report.execution_plan.case_ids.some((id) => typeof id !== 'string' || !id)
        || new Set(report.execution_plan.case_ids).size !== report.execution_plan.case_ids.length
        || !Number.isSafeInteger(report.execution_plan.repetitions) || report.execution_plan.repetitions < 1
        || !['pass', 'fail'].includes(report.result) || !Array.isArray(report.measurements)) {
      exclude('missing-provenance'); continue;
    }
    const plan = report.execution_plan;
    const seen = new Set();
    const valid = report.measurements.every((item) => {
      if (!isRecord(item) || typeof item.id !== 'string' || !plan.case_ids.includes(item.id)
          || !Number.isSafeInteger(item.repetition) || item.repetition < 1 || item.repetition > plan.repetitions
          || !['development', 'held_out'].includes(item.split)) return false;
      const key = JSON.stringify([item.id, item.repetition]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!valid) { exclude('invalid-or-duplicate-attempt'); continue; }
    if (!report.measurements.every(consistentAttempt)) { exclude('inconsistent-attempt-evidence'); continue; }
    const expectedAttempts = plan.case_ids.length * plan.repetitions;
    const complete = plan.complete === true && seen.size === expectedAttempts;
    if (report.result === 'pass' && (!complete || report.measurements.some((item) => !item.successful))) {
      exclude('inconsistent-report-result'); continue;
    }
    reportAudits.push({ source, result: report.result, expected_attempts: expectedAttempts,
      recorded_attempts: seen.size, complete });
    for (const item of report.measurements) {
      const conditions = { model_sha256: report.model_sha256, executable_sha256: report.koboldcpp_executable_sha256,
        benchmark_sha256: report.benchmark_sha256, koboldcpp_version: report.koboldcpp_version || null,
        seed: report.seed, generation_settings: canonical(report.generation_settings), split: item.split,
        hint_mode: item.hint_mode ?? null };
      const key = JSON.stringify(conditions);
      let group = groups.get(key);
      if (!group) {
        group = { ...conditions, sources: new Set(), cases: new Set(), attempts: 0, incomplete: new Set(), failed: new Set(),
          metrics: Object.fromEntries(metricNames.map((name) => [name, { observed: 0, passed: 0 }])) };
        groups.set(key, group);
      }
      group.sources.add(source);
      group.cases.add(item.id);
      if (!complete) group.incomplete.add(source);
      if (report.result === 'fail') group.failed.add(source);
      group.attempts += 1;
      for (const name of metricNames) {
        if (typeof item[name] !== 'boolean') continue;
        group.metrics[name].observed += 1;
        if (item[name]) group.metrics[name].passed += 1;
      }
    }
  }
  return { groups: [...groups.values()].map(({ sources, cases, incomplete, failed, ...group }) => ({ ...group,
    sources: [...sources], unique_cases: cases.size, incomplete_reports: incomplete.size, failed_reports: failed.size })),
    report_audits: reportAudits, excluded };
}
