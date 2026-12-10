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
    failure,
    summary,
  };
}
