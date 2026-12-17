export const ciLaneDefinitions = Object.freeze([
  'checkout', 'setup_node', 'install', 'regular', 'links', 'electron_node', 'command', 'cli', 'session_lock',
  'cli_workflow', 'executor', 'legacy_migration', 'embedding', 'kobold_process', 'completion', 'comparison',
  'mcp_stdio', 'mcp_http', 'mcp_oauth', 'web', 'audio', 'autocomplete',
  ...['safe_storage', 'electron_runtime', 'hidden_gui', 'visible_gui', 'packaged'].map((id) => ({
    id, linuxStep: `${id}_linux`, desktopStep: `${id}_desktop`,
  })),
].map((entry) => typeof entry === 'string' ? Object.freeze({ id: entry }) : Object.freeze(entry)));

export function buildCiLaneStatus({ os, nodeVersion, runtimeVersion, commit, runId, runAttempt, steps = {}, job = 'matrix' } = {}) {
  if (!['Linux', 'Windows', 'macOS'].includes(os) || !['matrix', 'legacy'].includes(job)) {
    throw new TypeError('CI job and runner OS must be explicit.');
  }
  const definitions = job === 'legacy' ? [{ id: 'checkout' }, { id: 'legacy_tests' }] : ciLaneDefinitions;
  const lanes = definitions.map(({ id, linuxStep, desktopStep }) => {
    const stepId = os === 'Linux' ? linuxStep ?? id : desktopStep ?? id;
    const outcome = steps?.[stepId]?.outcome;
    const status = ['success', 'failure', 'cancelled', 'skipped'].includes(outcome) ? outcome : 'not_reported';
    return { id, step_id: stepId, status };
  });
  const identityComplete = typeof commit === 'string' && /^[a-f\d]{40}$/iu.test(commit)
    && typeof runId === 'string' && /^\d+$/u.test(runId)
    && typeof runAttempt === 'string' && /^[1-9]\d*$/u.test(runAttempt)
    && typeof runtimeVersion === 'string' && /^\d+\.\d+\.\d+/u.test(runtimeVersion)
    && (job === 'legacy' || (typeof nodeVersion === 'string' && /^\d+\.x$/u.test(nodeVersion)));
  return { schema_version: 1, job, os, node_version: nodeVersion ?? null, runtime_version: runtimeVersion ?? null,
    commit: commit ?? null, run_id: runId ?? null, run_attempt: runAttempt ?? null, identity_complete: identityComplete,
    complete: identityComplete && lanes.every(({ status }) => status === 'success'), lanes };
}
