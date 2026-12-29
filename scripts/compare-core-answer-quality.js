import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function compareCoreAnswerQuality(baseline, candidate, { allowProductDifference = false } = {}) {
  function inspect(rows) {
    const header = rows[0];
    if (header?.phase !== 'start' || !/^(answer|scenario)_/u.test(header.suite ?? '') || rows.at(-1)?.phase !== 'complete') {
      throw new Error('Complete answer evaluation ledgers are required.');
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
      throw new Error('Incomplete answer trial matrix.');
    }
    return { header, models, trials };
  }
  const a = inspect(baseline), b = inspect(candidate);
  for (const field of ['suite', 'names', 'seeds', 'cases', 'product_sha256', 'evaluator_sha256', 'config_sha256',
    'corpus_sha256', 'contracts_sha256', 'profile_policy', 'generation_policy', 'max_workflow_roles']) {
    if (field === 'product_sha256' && allowProductDifference) continue;
    if (JSON.stringify(a.header[field]) !== JSON.stringify(b.header[field])) throw new Error('Conditions differ: ' + field);
  }
  for (const [name, model] of a.models) {
    if (model.model_sha256 !== b.models.get(name)?.model_sha256 || model.executable_sha256 !== b.models.get(name)?.executable_sha256) {
      throw new Error('Model or executable differs: ' + name);
    }
  }
  function summarize(run, model) {
    const rows = [...run.trials.values()].filter(row => row.model === model);
    const answers = rows.filter(row => typeof row.answer === 'string');
    const categories = run.header.suite.startsWith('scenario_') ? Object.fromEntries([...new Set(rows.map(row => row.intent))].map(intent => {
      const group = rows.filter(row => row.intent === intent);
      return [intent, { trials: group.length, answers: group.filter(row => typeof row.answer === 'string').length,
        errors: group.filter(row => row.code).length, direct: group.filter(row => row.installed_roles?.length === 0).length }];
    })) : undefined;
    return { trials: rows.length, answers: answers.length, fact_pass: rows.filter(row => row.fact_check === true).length,
      fact_fail: rows.filter(row => row.fact_check === false).length, errors: rows.filter(row => row.code).length,
      mean_answer_chars: answers.length ? Math.round(answers.reduce((sum, row) => sum + row.answer.length, 0) / answers.length) : null,
      ...(categories ? { categories } : {}) };
  }
  return Object.fromEntries(a.header.names.map(name => [name, [summarize(a, name), summarize(b, name)]]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const allowProductDifference = args.includes('--allow-product-difference');
  const [left, right] = args.filter(arg => arg !== '--allow-product-difference');
  if (!left || !right) throw new Error('Specify two answer evaluation ledgers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  console.log(JSON.stringify(compareCoreAnswerQuality(await load(left), await load(right), { allowProductDifference }), null, 2));
}
