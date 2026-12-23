const failureEvents = new Set([
  'workflow-run-failed', 'workflow-role-failed', 'agent_runner_failed',
  'agent_role_invocation_failed', 'core_workflow_install_failed', 'gui_run_action_failed',
]);
const startedEvents = new Set(['workflow-role-started', 'agent_role_invocation_started']);
const completedEvents = new Set(['workflow-role-completed', 'agent_role_invocation_completed']);

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'WORKFLOW_DIAGNOSIS_NO_EVENTS' });
}

function timestamp(record) { return record.timestamp ?? record.timestamp_utc ?? ''; }
function compareTimestamps(left, right) {
  const leftValue = timestamp(left); const rightValue = timestamp(right);
  const leftEpoch = Date.parse(leftValue); const rightEpoch = Date.parse(rightValue);
  if (Number.isFinite(leftEpoch) && Number.isFinite(rightEpoch) && leftEpoch !== rightEpoch) return leftEpoch - rightEpoch;
  return leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
}
function processId(record) { return Number.isSafeInteger(record.process_id) ? record.process_id : 0; }
function eventData(record) { return record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data : record; }

function selectLegacyRun(events) {
  const requests = events.filter((record) => record.event === 'gui_request_received').sort(compareTimestamps);
  if (requests.length) {
    const request = requests.at(-1);
    const requestTime = timestamp(request);
    const guiPid = processId(request);
    const requestEvents = events.filter((record) => timestamp(record) >= requestTime && processId(record) === guiPid);
    const agentStart = requestEvents.find((record) => record.event === 'gui_agent_process_started');
    const agentPid = Number.isSafeInteger(eventData(agentStart ?? {}).process_id) ? eventData(agentStart).process_id : 0;
    const selected = events.filter((record) => timestamp(record) >= requestTime
      && (processId(record) === guiPid || (agentPid > 0 && processId(record) === agentPid)));
    return { events: selected, started: requestTime, guiPid, agentPid };
  }
  const starts = events.filter((record) => record.event === 'agent_runner_started').sort(compareTimestamps);
  if (starts.length) {
    const start = starts.at(-1);
    const started = timestamp(start);
    const pid = processId(start);
    return { events: events.filter((record) => timestamp(record) >= started && processId(record) === pid), started, guiPid: 0, agentPid: pid };
  }
  return { events: [...events].sort(compareTimestamps), started: '', guiPid: 0, agentPid: 0 };
}

function safeFailure(record) {
  const data = eventData(record);
  return {
    event: record.event,
    role: typeof data.role === 'string' ? data.role : '',
    exception_type: typeof data.exception_type === 'string' ? data.exception_type.slice(0, 160) : '',
    script: typeof data.script === 'string' ? data.script.slice(0, 512) : '',
    line: Number.isSafeInteger(data.line) && data.line >= 0 ? data.line : 0,
    error_code: typeof data.error_code === 'string' ? data.error_code.slice(0, 64) : '',
  };
}

function failureCategory(code) {
  if (typeof code !== 'string' || !/^[A-Z0-9_-]{1,64}$/u.test(code)) return 'unknown';
  if (/CANCEL|ABORT/u.test(code)) return 'cancelled';
  if (/DENIED|PERMISSION|FORBIDDEN|APPROVAL/u.test(code)) return 'denied';
  if (/TIMEOUT|TIMED_OUT/u.test(code)) return 'timeout';
  if (/VALIDATION|SCHEMA|CONTRACT|INVALID/u.test(code)) return 'validation';
  if (/SAVE|PERSIST|STORAGE|WRITE/u.test(code)) return 'storage';
  return 'unknown';
}

// 同じ失敗のロール通知と実行全体の通知を二重に数えない。
function summarizeRecovery(events) {
  const pending = new Set();
  const failureCategories = {};
  let rejections = 0, retries = 0, recovered = 0, roleFailures = 0;
  const ordered = [...events].sort(compareTimestamps);
  const runFailed = ordered.some((record) => record.event === 'workflow-run-failed');
  for (const record of ordered) {
    const data = eventData(record);
    const role = typeof data.role === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(data.role) ? data.role : null;
    if (record.event === 'model_retry_started') {
      if (Number.isSafeInteger(data.attempt) && data.attempt > 0) retries++;
    } else if (record.event === 'model_validation_rejected') {
      rejections++;
      if (role) pending.add(role);
    } else if (completedEvents.has(record.event) && role && pending.delete(role)) {
      recovered++;
    } else if (record.event === 'workflow-role-failed' || record.event === 'agent_role_invocation_failed') {
      const category = failureCategory(data.error_code);
      failureCategories[category] = (failureCategories[category] ?? 0) + 1;
      roleFailures++;
    }
  }
  if (!roleFailures && runFailed) {
    const failure = ordered.filter((record) => record.event === 'workflow-run-failed').at(-1);
    failureCategories[failureCategory(eventData(failure).error_code)] = 1;
  }
  return { validation_rejections: rejections, retry_attempts: retries, recovered_roles: recovered, unresolved_roles: pending.size,
    failure_categories: failureCategories, run_failed: runFailed };
}

const timingStages = new Set(['reference_retrieval', 'input_preparation', 'model_request', 'role_execution',
  'validation', 'persistence', 'workspace_commit', 'total']);
const timingStatuses = new Set(['passed', 'failed', 'cancelled', 'paused']);

function summarizeTimings(events) {
  const timings = {};
  for (const record of events) {
    if (record.event !== 'workflow_stage_timing') continue;
    const { stage, status, elapsed_ms: elapsed } = eventData(record);
    if (!timingStages.has(stage) || !timingStatuses.has(status)) continue;
    const entry = timings[stage] ??= { count: 0, measured_ms: 0, missing: 0, failed: 0, cancelled: 0 };
    entry.count++;
    if (Number.isSafeInteger(elapsed) && elapsed >= 0) entry.measured_ms += elapsed;
    else entry.missing++;
    if (status === 'failed') entry.failed++;
    if (status === 'cancelled') entry.cancelled++;
  }
  return timings;
}

// 各段階は包含関係を持つため、段階間の合算は行わない。
function summarizeTimingQuality(events) {
  const samples = new Map();
  let totalRecords = 0;
  let measuredTotal = false;
  for (const event of events) {
    if (event.event !== 'workflow_stage_timing') continue;
    const { stage, status, elapsed_ms: elapsed } = eventData(event);
    if (!timingStages.has(stage) || !timingStatuses.has(status)) continue;
    const sample = samples.get(stage) ?? { values: [], missing: 0, statuses: {} };
    const statusSample = sample.statuses[status] ??= { values: [], missing: 0 };
    const measured = Number.isSafeInteger(elapsed) && elapsed >= 0;
    if (measured) {
      sample.values.push(elapsed);
      statusSample.values.push(elapsed);
    } else {
      sample.missing++;
      statusSample.missing++;
    }
    samples.set(stage, sample);
    if (stage === 'total') { totalRecords++; measuredTotal = measured; }
  }
  const summarize = ({ values, missing }) => {
    values.sort((a, b) => a - b);
    const percentile = (fraction) => values.length ? values[Math.ceil(values.length * fraction) - 1] : null;
    return { measured: values.length, missing, p50_ms: percentile(0.5), p95_ms: percentile(0.95) };
  };
  const distributions = {};
  const byStatus = {};
  for (const [stage, sample] of samples) {
    distributions[stage] = summarize(sample);
    byStatus[stage] = Object.fromEntries(Object.entries(sample.statuses).map(([status, values]) => [status, summarize(values)]));
  }
  return { total_records: totalRecords, total_status: totalRecords > 1 ? 'duplicate'
    : totalRecords === 0 || !measuredTotal ? 'missing' : 'measured', distributions, by_status: byStatus };
}

export function summarizeWorkflowStageTimings(events) {
  if (!Array.isArray(events)) throw new TypeError('Workflow timing events must be an array.');
  return { timings: summarizeTimings(events), timing_quality: summarizeTimingQuality(events) };
}

export function diagnoseWorkflowLog(text, { logPath = '' } = {}) {
  if (typeof text !== 'string') throw new TypeError('Workflow log content must be text.');
  const events = [];
  let invalidLineCount = 0;
  for (const line of text.split(/\r?\n/u)) {
    if (!line.trim()) continue;
    try {
      const record = JSON.parse(line);
      if (record && typeof record === 'object' && !Array.isArray(record)
          && typeof record.event === 'string' && timestamp(record)) events.push(record);
    } catch { invalidLineCount += 1; }
  }
  const currentRuns = events.filter((record) => record.event === 'workflow-run-started'
    && typeof record.workflow_run_id === 'string' && record.workflow_run_id);
  let selected;
  let workflowRunId = '';
  let runStartedUtc = '';
  let guiPid = 0;
  let agentPid = 0;
  if (currentRuns.length) {
    currentRuns.sort(compareTimestamps);
    const latest = currentRuns.at(-1);
    workflowRunId = latest.workflow_run_id;
    runStartedUtc = timestamp(latest);
    guiPid = processId(latest);
    agentPid = guiPid;
    selected = events.filter((record) => record.workflow_run_id === workflowRunId);
  } else {
    const legacy = selectLegacyRun(events);
    selected = legacy.events;
    runStartedUtc = legacy.started;
    guiPid = legacy.guiPid;
    agentPid = legacy.agentPid;
  }
  if (!selected.some((record) => record.event === 'workflow-run-started' || record.event === 'agent_runner_started'
      || record.event === 'gui_agent_process_started' || startedEvents.has(record.event))) {
    throw invalid('有効なワークフロー実行イベントがありません。');
  }

  const failed = selected.filter((record) => failureEvents.has(record.event)).at(-1) ?? null;
  const finished = selected.filter((record) => record.event === 'agent_runner_finished' || record.event === 'workflow-run-completed').at(-1) ?? null;
  const rolesStarted = selected.filter((record) => startedEvents.has(record.event))
    .map((record) => eventData(record).role).filter((role) => typeof role === 'string');
  const rolesCompleted = selected.filter((record) => completedEvents.has(record.event))
    .map((record) => eventData(record).role).filter((role) => typeof role === 'string');
  const hasRun = selected.some((record) => record.event === 'workflow-run-started' || record.event === 'agent_runner_started'
    || record.event === 'gui_agent_process_started' || startedEvents.has(record.event));
  const failure = failed ? safeFailure(failed) : null;
  let summary = hasRun ? '実行エラーは記録されていません。' : 'エージェント実行イベントが見つかりません。';
  if (failure) summary = `実行中にエラーが記録されています: ${failure.error_code || failure.exception_type || failure.event}`;
  else if (finished) {
    const data = eventData(finished);
    const phase = typeof data.final_phase === 'string' ? data.final_phase : '';
    summary = `実行は終了しました。${phase ? `最終フェーズ: ${phase}` : '完了しました。'}`;
  }
  return {
    log_path: logPath,
    workflow_run_id: workflowRunId,
    run_started_utc: runStartedUtc,
    gui_process_id: guiPid,
    agent_process_id: agentPid,
    event_count: selected.length,
    invalid_line_count: invalidLineCount,
    roles_started: rolesStarted,
    roles_completed: rolesCompleted,
    recovery: summarizeRecovery(selected),
    timings: summarizeTimings(selected),
    timing_quality: summarizeTimingQuality(selected),
    failure,
    summary,
  };
}
