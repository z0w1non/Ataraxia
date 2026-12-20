import { performance } from 'node:perf_hooks';

export function findFailedGuiSmokeChecks(checks) {
  return checks.filter(([, failed]) => {
    try { return Boolean(failed()); } catch { return true; }
  }).map(([name]) => name);
}

const stages = Object.freeze({
  settings: ['settings-search', 'display-settings', 'configuration', 'settings-drawers', 'settings-navigation',
    'command-policy', 'model-parameters', 'model-presets', 'model-preset-import', 'model-profiles'],
  project: ['create-project', 'create-session', 'project-accordion', 'project-duplicate', 'project-rename', 'project-delete'],
  conversation: ['create-project', 'create-session', 'conversation-exchange', 'conversation-branch'],
  media: ['create-project', 'create-session', 'media-tools'],
});

export function createGuiSmokeMeasurements(sample = () => {
  const cpu = process.cpuUsage();
  return { time: performance.now(), cpu: cpu.user + cpu.system, rss: process.memoryUsage().rss };
}) {
  let previous = sample();
  let current;
  const entries = [];
  const details = [];
  let detail;
  let detailStart;
  function closeDetail(next) {
    if (!detail) return;
    details.push({ parent: current, stage: detail, elapsed_ms: Math.round(next.time - detailStart.time),
      cpu_us: next.cpu - detailStart.cpu, rss_bytes: next.rss });
    detail = null;
  }
  function record() {
    const next = sample();
    closeDetail(next);
    if (current) entries.push({ stage: current, elapsed_ms: Math.round(next.time - previous.time),
      cpu_us: next.cpu - previous.cpu, rss_bytes: next.rss });
    previous = next;
  }
  return {
    mark(stage) { if (current) record(); current = stage; },
    checkpoint(stage) {
      if (!current || typeof stage !== 'string' || !/^[a-z][a-z-]{0,40}$/u.test(stage)) throw new TypeError('GUI詳細段階が不正です。');
      const next = sample();
      closeDetail(next);
      detail = stage;
      detailStart = next;
    },
    detailSnapshot() { return details.map((entry) => ({ ...entry })); },
    finish(stage) {
      if (stage) { if (current) record(); current = stage; }
      if (current) record();
      current = null;
      return [...entries];
    },
  };
}

export function parseFocusedGuiFeature(args) {
  if (!Array.isArray(args)) throw new TypeError('GUI検証の機能指定が不正です。');
  if (!args.length) return null;
  const feature = args.length === 1 ? args[0] : args.length === 2 && args[0] === '--feature' ? args[1] : null;
  if (!Object.hasOwn(stages, feature)) throw new TypeError('GUI検証の機能指定が不正です。');
  return feature;
}

export function resolveFocusedGuiFeature(args) {
  const flags = args.filter((arg) => typeof arg === 'string' && arg.startsWith('--ataraxia-hidden-feature'));
  if (!flags.length) return null;
  if (flags.length !== 1 || !args.includes('--ataraxia-gui-smoke') || !args.includes('--ataraxia-hidden-ui-smoke')
      || !flags[0].startsWith('--ataraxia-hidden-feature=')) throw new TypeError('GUI検証の機能指定が不正です。');
  return parseFocusedGuiFeature(['--feature', flags[0].slice('--ataraxia-hidden-feature='.length)]);
}

export function assessFocusedGuiResult(feature, result) {
  const expected = Object.hasOwn(stages, feature) ? stages[feature] : null;
  return Boolean(expected && result?.feature === feature && result.passed === true
    && Array.isArray(result.stages) && result.stages.length === expected.length
    && result.stages.every((entry, index) => entry.stage === expected[index] && entry.passed === true));
}

export async function runFocusedGuiSmoke(feature, { perform, close, now = () => performance.now() }) {
  if (!Object.hasOwn(stages, feature)) throw new TypeError('GUI検証の機能指定が不正です。');
  const context = {};
  const measured = [];
  try {
    for (const stage of stages[feature]) {
      const started = now();
      let evidence;
      try { evidence = await perform(stage, context); }
      catch (error) { throw new Error(`GUI検証の実行に失敗しました: ${stage}`, { cause: error }); }
      if (evidence?.passed !== true) throw new Error(`GUI検証に失敗しました: ${stage}`);
      if (stage === 'create-project') {
        if (!evidence.projectName) throw new Error('create-project: プロジェクト名がありません。');
        context.projectName = evidence.projectName;
      }
      if (stage === 'create-session') {
        if (!evidence.sessionId) throw new Error('create-session: セッションIDがありません。');
        context.sessionId = evidence.sessionId;
      }
      measured.push({ stage, passed: true, elapsed_ms: Math.round(now() - started) });
    }
    return { feature, passed: true, stages: measured };
  } finally {
    await close();
  }
}
