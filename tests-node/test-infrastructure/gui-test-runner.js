import { performance } from 'node:perf_hooks';
import { UNCONFIRMED_PROCESS_EXIT_CODE } from '../owned-smoke-environment.js';
import { buildModuleImporters, findDependentPaths, findUnboundedRuntimeImports } from './changed-module-dependencies.js';

export function parseGuiTestArguments(args = []) {
  const result = { changed: false, paths: [], prioritize: false };
  if (!Array.isArray(args)) throw new TypeError('GUI検証の引数が不正です。');
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--changed' && !result.changed) result.changed = true;
    else if (arg === '--prioritize' && !result.prioritize) result.prioritize = true;
    else if (arg === '--changed-path') {
      const file = args[++index];
      if (typeof file !== 'string' || !file || file.startsWith('-')) throw new TypeError('変更パスが不正です。');
      result.changed = true;
      result.paths.push(file);
    } else throw new TypeError('GUI検証の引数が不正です。');
  }
  return result;
}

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

// 判定対象の候補を絞り、実際の逆依存を確認してからGUI省略を決める。
function isNonGuiCodeCandidate(file) {
  return typeof file === 'string'
    && !/(?:^|[-/.])(?:gui|ui|electron|desktop|sandbox)(?:[-/.]|$)/iu.test(file)
    && (/^src\/domain\/[\w-]+\.js$/u.test(file)
      || /^tests-node\/domain\/[\w-]+\.test\.js$/u.test(file)
      || /^scripts\/(?:development|evaluate|measure|aggregate|find-development|replay)-[\w-]+\.js$/u.test(file)
        && !/(?:^|[-/.])(?:test|validation)(?:[-/.]|$)/iu.test(file));
}

export function selectGuiChangeImpact(changedPaths, { deletedPaths = [], sources = null } = {}) {
  if (!Array.isArray(changedPaths) || !changedPaths.length || !Array.isArray(deletedPaths) || deletedPaths.length) {
    return { kind: 'unknown' };
  }
  const isNonGui = (file) => isNonGuiCodeCandidate(file) || typeof file === 'string'
    && /^(?:docs\/(?:[\w-]+\/)*[\w-]+|tests\/README|README)\.md$/u.test(file);
  if (!changedPaths.every(isNonGui)) return { kind: 'unknown' };
  const code = changedPaths.filter(isNonGuiCodeCandidate);
  if (code.length) {
    if (!(sources instanceof Map) || code.some((file) => !sources.has(file))
        || findUnboundedRuntimeImports(sources).some((file) => file.startsWith('src/'))) return { kind: 'unknown' };
    // Domain同士の連鎖も追い、製品の他の層へ到達した変更は省略しない。
    const importers = buildModuleImporters({ sources, changedPaths: code });
    for (const file of code) {
      const dependents = findDependentPaths({ changedPaths: [file], importers });
      if ([...dependents].some((dependent) =>
        (dependent.startsWith('src/') && !(file.startsWith('src/domain/') && isNonGuiCodeCandidate(dependent)))
        || /^tests-node\/(?:electron\/|.*(?:gui|ui)-)/iu.test(dependent))) return { kind: 'unknown' };
    }
  }
  return { kind: 'none' };
}

const guiSmokeFeatureRules = Object.freeze({
    'src/electron/model-parameter-fields.js': 'settings',
    'src/electron/gui-smoke-display-settings.js': 'settings',
    'src/electron/gui-smoke-command-policy.js': 'settings',
    'src/electron/gui-smoke-settings-drawers.js': 'settings-layout',
    'src/electron/gui-smoke-model-parameters.js': 'settings',
    'src/electron/gui-smoke-model-presets.js': 'settings',
    'src/electron/gui-smoke-model-profiles.js': 'settings',
    'src/electron/gui-smoke-text-model-acquisition.js': 'settings',
    'src/electron/gui-smoke-media-model-acquisition.js': 'settings',
    'src/electron/media-model-acquisition-ui.js': 'settings',
    'src/electron/gui-smoke-media.js': 'media',
    'src/electron/gui-smoke-mcp-tools.js': 'mcp',
});

export function selectGuiSmokeFeatures(changedPaths, { deletedPaths = [] } = {}) {
  const rules = guiSmokeFeatureRules;
  if (!Array.isArray(deletedPaths) || deletedPaths.length || !Array.isArray(changedPaths) || !changedPaths.length
      || changedPaths.some((file) => !Object.hasOwn(rules, file))) return null;
  const selected = ['settings', 'settings-layout', 'project', 'conversation', 'media', 'mcp'].filter((feature) =>
    changedPaths.some((file) => rules[file] === feature));
  return selected.includes('settings') ? selected.filter((feature) => feature !== 'settings-layout') : selected;
}

// スモーク専用補助だけの変更では通常のGUI全体を実行し、製品コードの変更は従来の逆依存検査へ渡す。
export function isGuiSmokeOnlyChange(paths) {
  return Array.isArray(paths) && paths.length > 0 && paths.every((file) =>
    typeof file === 'string' && file.startsWith('src/electron/gui-smoke-') && Object.hasOwn(guiSmokeFeatureRules, file));
}

export function runGuiTestCommands(suiteIds, run, { now = () => performance.now(), onMeasurement = () => {}, features = null, combined = false, changedPaths = [], impact = 'unknown' } = {}) {
  if (impact === 'none') return 0;
  const confirmedLaunchFailure = (error, result) => !result?.pid
    && ['ENOENT', 'EACCES', 'EPERM', 'EINVAL'].includes(error?.code);
  function measure(stage, args) {
    const start = now();
    let result;
    let thrown;
    try { result = run(args); return result; }
    catch (error) { thrown = error; throw error; }
    finally {
      const exitCode = Number.isSafeInteger(result?.status) ? result.status : null;
      const error = thrown ?? result?.error;
      const outcome = error?.code === 'ETIMEDOUT' ? 'timeout' : error ? 'unavailable'
        : exitCode === 0 ? 'passed' : exitCode === null ? 'unavailable' : 'failed';
      onMeasurement({ stage, elapsed_ms: Math.round(now() - start), exit_code: exitCode, outcome });
    }
  }
  let exitCode = 0, primaryError;
  try {
    const focused = Boolean(features?.length && changedPaths.length);
    const commands = [
      ...(focused && !isGuiSmokeOnlyChange(changedPaths) ? [['tests-node/run-test-and-prune.js', ...changedPaths.flatMap((file) => ['--changed-path', file]), '--defer-prune']]
        : (combined && suiteIds.length ? ['gui-combined'] : suiteIds).map((id) => ['tests-node/run-test-and-prune.js', '--suite', id, '--partition', 'regular', '--defer-prune'])),
      ...(features?.length ? features.map((feature) => ['tests-node/run-electron-hidden-ui-smoke.js', feature])
        : [['tests-node/run-electron-hidden-ui-smoke.js']]),
    ];
    for (const args of commands) {
      const stage = args[0].includes('run-test-and-prune') ? args[1] === '--suite' ? args[2] : 'changed-node' : 'hidden-ui';
      const result = measure(stage, args);
      // 強制終了された子や期限切れの子は子孫の終了を確認できない。
      if (!result || result.signal || result.error && !confirmedLaunchFailure(result.error, result)
          || !result.error && !Number.isSafeInteger(result.status)) {
        exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
        break;
      }
      if (result.error) throw result.error;
      if (result.status !== 0) {
        exitCode = result.status ?? 1;
        break;
      }
    }
  } catch (error) {
    primaryError = error;
    if (!confirmedLaunchFailure(error)) exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
  } finally {
    if (exitCode !== UNCONFIRMED_PROCESS_EXIT_CODE) try {
      const cleanup = measure('evidence-prune', ['tests-node/prune-evidence.js', '--apply']);
      if (!cleanup || cleanup.signal || cleanup.error && !confirmedLaunchFailure(cleanup.error, cleanup)
          || !cleanup.error && !Number.isSafeInteger(cleanup.status)) {
        exitCode = UNCONFIRMED_PROCESS_EXIT_CODE;
      } else {
        if (cleanup.error) throw cleanup.error;
        if (exitCode === 0 && cleanup.status !== 0) exitCode = cleanup.status ?? 1;
      }
    } catch (cleanupError) {
      if (!confirmedLaunchFailure(cleanupError)) { exitCode = UNCONFIRMED_PROCESS_EXIT_CODE; }
      else {
        if (primaryError) throw new AggregateError([primaryError, cleanupError], 'GUI検証と証跡整理が失敗しました。');
        if (exitCode === 0) throw cleanupError;
      }
    }
  }
  if (exitCode === UNCONFIRMED_PROCESS_EXIT_CODE) return exitCode;
  if (primaryError) throw primaryError;
  return exitCode;
}
