import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { briefPlanItem } from './development-progress.js';
import { assessCodexEfficiencyAcceptance, compareDevelopmentWorkTrials, saveDevelopmentWorkReport } from './development-work-measurement.js';

// 照会時刻を除き、必要な状態・根拠末尾・依存判定が一致することを確認する。
export function compareProgressViews(full, brief) {
  if (!Array.isArray(full?.selected) || !full.selected.length || !Array.isArray(full.explanations)) return false;
  return isDeepStrictEqual(full.plan, brief?.plan) && isDeepStrictEqual(full.migration, brief?.migration)
    && isDeepStrictEqual(full.validationScope, brief?.validationScope)
    && isDeepStrictEqual(full.selected.map((item) => briefPlanItem(item)), brief?.selected)
    && isDeepStrictEqual(full.explanations, brief?.explanations);
}

export async function measureProgressOutput(root) {
  const trials = { baseline: [], candidate: [] };
  const observations = [];
  const conditions = process.platform + '-node' + process.versions.node.split('.')[0] + '-progress-item';
  for (let round = 0; round < 5; round++) {
    const pair = {};
    for (const mode of round % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
      const started = performance.now();
      const result = spawnSync(process.execPath, ['scripts/development-progress.js', '--json', '--item', 'DEV-120',
        ...(mode === 'candidate' ? ['--brief'] : [])], { cwd: root, encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
      const elapsed = Math.round(performance.now() - started);
      if (result.error || result.signal || result.status !== 0) throw new Error('進捗照会に失敗しました。');
      pair[mode] = { view: JSON.parse(result.stdout), elapsed, bytes: Buffer.byteLength(result.stdout) + Buffer.byteLength(result.stderr) };
    }
    const equivalent = compareProgressViews(pair.baseline.view, pair.candidate.view);
    const changed = structuredClone(pair.candidate.view);
    changed.selected[0].state = changed.selected[0].state === '完了' ? '実施中' : '完了';
    const detected = !compareProgressViews(pair.baseline.view, changed);
    if (!equivalent || !detected) throw new Error('進捗照会の比較結果が一致しません。');
    for (const mode of ['baseline', 'candidate']) {
      const { elapsed, bytes } = pair[mode];
      const saved = await saveDevelopmentWorkReport(root, { case_id: 'progress-item', conditions, events: [
        { type: 'start', at_ms: 0 }, { type: 'tool', at_ms: elapsed, output_bytes: bytes },
        { type: 'check', at_ms: elapsed, id: 'view-equivalence', passed: equivalent },
        { type: 'check', at_ms: elapsed, id: 'negative-control', passed: detected }, { type: 'finish', at_ms: elapsed },
      ] });
      trials[mode].push([saved.report.record]);
      observations.push({ round: round + 1, mode, id: saved.id });
    }
  }
  const input = { baseline_trials: trials.baseline, candidate_trials: trials.candidate };
  return { observations, comparison: compareDevelopmentWorkTrials(input), acceptance: assessCodexEfficiencyAcceptance(input) };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  if (process.argv.slice(2).join(' ') !== '--run') throw new TypeError('--run を指定してください。');
  const root = fileURLToPath(new URL('../', import.meta.url));
  process.stdout.write(JSON.stringify(await measureProgressOutput(root)) + '\n');
}
