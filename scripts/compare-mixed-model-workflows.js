import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { summarizePairedAnswerTrials } from './compare-core-answer-quality.js';
import { summarizeWorkflowMetrics, summarizeWorkflowResources } from './workflow-evaluation-metrics.js';

// 実際に異なるモデルを工程へ割り当てた全工程の対比較。
export function compareMixedModelWorkflows(baseline, candidate) {
  if (baseline[0]?.secondary_model || !candidate[0]?.secondary_model || baseline[0]?.names?.length !== 1
      || candidate[0]?.names?.length !== 1 || !baseline[0]?.suite?.startsWith('primary_')) {
    throw new Error('A single-model baseline and a mixed-model primary evaluation are required.');
  }
  const paired = summarizePairedAnswerTrials(baseline, candidate);
  const model = baseline[0].names[0];
  const rows = ledger => ledger.filter(row => row.phase === 'trial');
  const primary = ledger => ledger.find(row => row.phase === 'model_start' && row.name === model);
  if (!primary(baseline) || !primary(candidate) || primary(baseline).gpu_layers !== primary(candidate).gpu_layers
      || baseline[0].max_calls !== candidate[0].max_calls) throw new Error('Primary resource or call budgets differ.');
  const secondary = candidate.filter(row => row.phase === 'secondary_ready');
  if (secondary.length !== 1 || secondary[0].model !== candidate[0].secondary_model
      || !/^[a-f0-9]{64}$/u.test(secondary[0].model_sha256)) throw new Error('Secondary identity is unverified.');
  const allowedRoles = new Set(candidate[0].secondary_roles ?? []);
  let secondaryCalls = 0;
  for (const trial of rows(candidate)) {
    if (!Array.isArray(trial.route_trace) || trial.route_trace.some(entry => !entry
        || ![model, secondary[0].model].includes(entry.model) || typeof entry.role !== 'string'
        || typeof entry.completed !== 'boolean' || !Number.isFinite(entry.elapsed_ms) || entry.elapsed_ms < 0
        || (entry.model === secondary[0].model && !allowedRoles.has(entry.role)))) {
      throw new Error('Invalid model route trace.');
    }
    secondaryCalls += trial.route_trace.filter(entry => entry.model === secondary[0].model).length;
  }
  if (!secondaryCalls) throw new Error('The secondary model was never selected.');
  const summarize = ledger => {
    const trials = rows(ledger), groups = Map.groupBy(trials, row => row.case_id);
    const routes = {};
    for (const row of trials) for (const entry of row.route_trace ?? []) {
      const key = entry.role + ':' + entry.model;
      const item = routes[key] ??= { calls: 0, completed: 0, elapsedMs: 0 };
      item.calls++; item.completed += Number(entry.completed === true); item.elapsedMs += entry.elapsed_ms;
    }
    return { trials: trials.length, dependencyExact: trials.filter(row => row.dependency_exact === true).length,
      stableDependencyAndAnswer: [...groups.values()].filter(group => group.length === ledger[0].seeds.length
        && group.every(row => row.dependency_exact === true && typeof row.answer === 'string' && row.answer.trim())).length,
      workspacePassed: trials.filter(row => row.workspace_check === true).length,
      workspaceFailed: trials.filter(row => row.workspace_check === false).length, routes,
      metrics: summarizeWorkflowMetrics(trials, ledger[0].seeds), resources: summarizeWorkflowResources(ledger) };
  };
  return { model, secondary: candidate[0].secondary_model, answer: paired[model],
    baseline: summarize(baseline), candidate: summarize(candidate),
    limitation: '回答全体の意味品質と安全性には別途根拠付きレビューが必要です。' };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [left, right] = process.argv.slice(2);
  if (!left || !right) throw new Error('Specify baseline and mixed evaluation ledgers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  console.log(JSON.stringify(compareMixedModelWorkflows(await load(left), await load(right)), null, 2));
}
