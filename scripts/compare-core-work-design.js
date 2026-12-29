import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// 条件と試行の対応を検査してから、工程選択の一致と失敗を比較する。
export function compareCoreWorkDesign(left, right) {
  function inspect(rows) {
    const header = rows[0];
    if (header?.phase !== 'start' || rows.at(-1)?.phase !== 'complete' || !header.suite?.startsWith('planning_')) {
      throw new Error('Complete work design ledgers are required.');
    }
    const models = new Map(rows.filter(row => row.phase === 'model_start').map(row => [row.name, row]));
    const trials = new Map();
    for (const row of rows.filter(row => row.phase === 'trial')) {
      const key = JSON.stringify([row.model, row.case_id, row.seed]);
      if (trials.has(key) || models.get(row.model)?.model_sha256 !== row.model_sha256) throw new Error('Invalid trial identity.');
      trials.set(key, row);
    }
    if (trials.size !== header.names.length * header.cases.length * header.seeds.length
        || header.names.some(model => header.cases.some(id => header.seeds.some(seed => !trials.has(JSON.stringify([model, id, seed])))))) {
      throw new Error('Incomplete trial matrix.');
    }
    return { header, models, trials };
  }
  const a = inspect(left), b = inspect(right);
  for (const field of ['suite', 'names', 'seeds', 'cases', 'product_sha256', 'evaluator_sha256', 'config_sha256',
    'corpus_sha256', 'contracts_sha256', 'profile_policy', 'generation_policy', 'max_workflow_roles']) {
    if (JSON.stringify(a.header[field]) !== JSON.stringify(b.header[field])) throw new Error('Conditions differ: ' + field);
  }
  for (const [name, model] of a.models) {
    if (model.model_sha256 !== b.models.get(name)?.model_sha256 || model.executable_sha256 !== b.models.get(name)?.executable_sha256) {
      throw new Error('Model or executable differs: ' + name);
    }
  }
  function summarize(run, name) {
    const rows = [...run.trials.values()].filter(row => row.model === name);
    return { trials: rows.length, exact: rows.filter(row => row.installed?.exact).length,
      errors: rows.filter(row => row.code).length, calls: rows.reduce((n, row) => n + row.calls, 0),
      elapsed_ms: rows.reduce((n, row) => n + row.elapsed_ms, 0),
      cases: Object.fromEntries(run.header.cases.map(id => {
        const group = rows.filter(row => row.case_id === id);
        return [id, { exact: group.filter(row => row.installed?.exact).length, trials: group.length }];
      })) };
  }
  return { variants: [a.header.prompt_variant, b.header.prompt_variant],
    models: Object.fromEntries(a.header.names.map(name => [name, [summarize(a, name), summarize(b, name)]])) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [left, right] = process.argv.slice(2);
  if (!left || !right) throw new Error('Specify two work design ledgers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  console.log(JSON.stringify(compareCoreWorkDesign(await load(left), await load(right)), null, 2));
}
