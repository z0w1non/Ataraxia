import { performance } from 'node:perf_hooks';

export function orderGuiSuitesForFeedback(ids, records, environment) {
  if (!Array.isArray(ids)) throw new TypeError('GUI suite一覧が不正です。');
  if (!Array.isArray(records) || !environment || !Object.keys(environment).length) return [...ids];
  const scores = new Map();
  for (const id of ids) {
    const observations = records.filter((record) => record?.schema_version === 1
      && record.context?.suite === id + ':regular'
      && Object.entries(environment).every(([key, value]) => record.context[key] === value)
      && ['passed', 'failed', 'timeout'].includes(record.status)
      && Number.isFinite(record.elapsed_ms) && record.elapsed_ms > 0).slice(-10);
    if (!observations.length) continue;
    const times = observations.map((entry) => entry.elapsed_ms).sort((a, b) => a - b);
    const median = (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2;
    scores.set(id, observations.filter((entry) => entry.status !== 'passed').length / observations.length / median);
  }
  return [...ids].sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0));
}

export function selectGuiSmokeFeatures(changedPaths, { deletedPaths = [] } = {}) {
  const rules = {
    'src/electron/model-parameter-fields.js': 'settings',
    'src/electron/gui-smoke-display-settings.js': 'settings',
    'src/electron/gui-smoke-command-policy.js': 'settings',
    'src/electron/gui-smoke-model-parameters.js': 'settings',
    'src/electron/gui-smoke-model-presets.js': 'settings',
    'src/electron/gui-smoke-model-profiles.js': 'settings',
    'src/electron/gui-smoke-media.js': 'media',
  };
  if (!Array.isArray(deletedPaths) || deletedPaths.length || !Array.isArray(changedPaths) || !changedPaths.length
      || changedPaths.some((file) => !Object.hasOwn(rules, file))) return null;
  return ['settings', 'project', 'conversation', 'media'].filter((feature) =>
    changedPaths.some((file) => rules[file] === feature));
}

export function runGuiTestCommands(suiteIds, run, { now = () => performance.now(), onMeasurement = () => {}, features = null } = {}) {
  function measure(stage, args) {
    const start = now();
    try { return run(args); }
    finally { onMeasurement({ stage, elapsed_ms: Math.round(now() - start) }); }
  }
  let exitCode = 0;
  try {
    const commands = [
      ...suiteIds.map((id) => ['tests-node/run-test-and-prune.js', '--suite', id, '--partition', 'regular', '--defer-prune']),
      ...(features?.length ? features.map((feature) => ['tests-node/run-electron-hidden-ui-smoke.js', feature])
        : [['tests-node/run-electron-hidden-ui-smoke.js']]),
    ];
    for (const args of commands) {
      const stage = args[0].includes('run-test-and-prune') ? args[2] : 'hidden-ui';
      const result = measure(stage, args);
      if (result.error) throw result.error;
      if (result.status !== 0) {
        exitCode = result.status ?? 1;
        break;
      }
    }
  } finally {
    const cleanup = measure('evidence-prune', ['tests-node/prune-evidence.js', '--apply']);
    if (cleanup.error) throw cleanup.error;
    if (exitCode === 0 && cleanup.status !== 0) exitCode = cleanup.status ?? 1;
  }
  return exitCode;
}
