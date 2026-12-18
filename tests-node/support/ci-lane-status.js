export const ciLaneDefinitions = Object.freeze([
  'checkout', 'setup_node', 'install', 'regular', 'links', 'electron_node', 'command', 'cli', 'session_lock',
  'cli_workflow', 'executor', 'legacy_migration', 'embedding', 'kobold_process', 'completion', 'comparison',
  'mcp_stdio', 'mcp_http', 'mcp_oauth', 'web', 'audio', 'autocomplete',
  { id: 'background_terminal', linuxStep: 'posix_terminal', desktopStep: 'posix_terminal', windowsStep: 'hidden_console' },
  ...['safe_storage', 'electron_runtime', 'hidden_gui', 'visible_gui', 'packaged'].map((id) => ({
    id, linuxStep: `${id}_linux`, desktopStep: `${id}_desktop`,
  })),
].map((entry) => typeof entry === 'string' ? Object.freeze({ id: entry }) : Object.freeze(entry)));

export function parseCiLaneEvidence(files) {
  const reports = [];
  const errors = [];
  for (const { name, text } of files) {
    let report;
    try { report = JSON.parse(text); }
    catch { errors.push('invalid_json:' + name); continue; }
    const hasIdentity = report && ['run_id', 'run_attempt', 'os', 'job'].every((key) => typeof report[key] === 'string')
      && (report.node_version === null || typeof report.node_version === 'string');
    const expectedName = hasIdentity && `ci-lanes-${report.run_id}-${report.run_attempt}-${report.os}-${report.job}-${report.node_version ?? 'legacy'}.json`;
    if (!report || name !== expectedName) {
      errors.push('filename_identity_mismatch:' + name);
      continue;
    }
    reports.push(report);
  }
  return { reports, errors };
}

export function buildCiLaneStatus({ os, nodeVersion, runtimeVersion, commit, runId, runAttempt, steps = {}, job = 'matrix' } = {}) {
  if (!['Linux', 'Windows', 'macOS'].includes(os) || !['matrix', 'legacy'].includes(job)) {
    throw new TypeError('CI job and runner OS must be explicit.');
  }
  const definitions = job === 'legacy' ? [{ id: 'checkout' }, { id: 'legacy_tests' }] : ciLaneDefinitions;
  const lanes = definitions.map(({ id, linuxStep, desktopStep, windowsStep }) => {
    const stepId = os === 'Windows' && windowsStep ? windowsStep : os === 'Linux' ? linuxStep ?? id : desktopStep ?? id;
    const outcome = steps?.[stepId]?.outcome;
    const status = ['success', 'failure', 'cancelled', 'skipped'].includes(outcome) ? outcome : 'not_reported';
    return { id, step_id: stepId, status };
  });
  const identityComplete = typeof commit === 'string' && /^[a-f\d]{40}$/iu.test(commit)
    && typeof runId === 'string' && /^[1-9]\d*$/u.test(runId) && runId.trim() === runId
    && typeof runAttempt === 'string' && /^[1-9]\d*$/u.test(runAttempt)
    && typeof runtimeVersion === 'string' && /^\d+\.\d+\.\d+$/u.test(runtimeVersion) && runtimeVersion.trim() === runtimeVersion
    && (job === 'legacy' || (typeof nodeVersion === 'string' && /^\d+\.x$/u.test(nodeVersion)
      && runtimeVersion.split('.')[0] === nodeVersion.split('.')[0]));
  return { schema_version: 1, job, os, node_version: nodeVersion ?? null, runtime_version: runtimeVersion ?? null,
    commit: commit ?? null, run_id: runId ?? null, run_attempt: runAttempt ?? null, identity_complete: identityComplete,
    complete: identityComplete && lanes.every(({ status }) => status === 'success'), lanes };
}

// 個別ジョブの成功だけでは全組の実行を証明できないため、同一実行の台帳を照合する。
export function assessCiMatrixReports(reports, { commit, runId, runAttempt } = {}) {
  const expected = new Set(['Linux', 'Windows', 'macOS'].flatMap((os) =>
    ['22.x', '24.x'].map((node) => JSON.stringify(['matrix', os, node]))));
  expected.add(JSON.stringify(['legacy', 'Windows', null]));
  const seen = new Set();
  const errors = [];
  if (!Array.isArray(reports)) return { complete: false, errors: ['invalid_reports'] };
  for (const report of reports) {
    const key = JSON.stringify([report?.job, report?.os, report?.node_version]);
    if (!expected.has(key) || seen.has(key)) { errors.push('unexpected_or_duplicate:' + key); continue; }
    seen.add(key);
    if (report.schema_version !== 1 || report.commit !== commit || report.run_id !== runId
        || report.run_attempt !== runAttempt || report.complete !== true || report.identity_complete !== true
        || !Array.isArray(report.lanes)) { errors.push('invalid_identity_or_result:' + key); continue; }
    if (report.lanes.some((lane) => !lane || typeof lane.step_id !== 'string'
        || !['success', 'failure', 'cancelled', 'skipped', 'not_reported'].includes(lane.status))) {
      errors.push('invalid_lanes:' + key);
      continue;
    }
    const steps = Object.fromEntries(report.lanes.map((lane) => [lane.step_id, { outcome: lane.status }]));
    const rebuilt = buildCiLaneStatus({ os: report.os, job: report.job, nodeVersion: report.node_version,
      runtimeVersion: report.runtime_version, commit, runId, runAttempt, steps });
    if (!rebuilt.complete || JSON.stringify(rebuilt.lanes) !== JSON.stringify(report.lanes)) errors.push('invalid_lanes:' + key);
  }
  for (const key of expected) if (!seen.has(key)) errors.push('missing:' + key);
  return { complete: errors.length === 0, errors };
}
