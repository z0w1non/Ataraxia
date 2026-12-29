import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// 完了した対応実験だけを比較し、回答内容の確認に必要な情報も保持する。
export function compareAdaptiveWorkflow(left, right) {
  const inspect = rows => {
    const header = rows[0], end = rows.at(-1);
    if (header?.phase !== 'start' || end?.phase !== 'complete' || !['adaptive_final', 'adaptive_validation', 'adaptive_chat', 'adaptive_criteria'].includes(header.suite)) {
      throw new Error('Complete adaptive evaluation ledgers are required.');
    }
    const models = new Map(rows.filter(row => row.phase === 'model_start').map(row => [row.name, row]));
    const trials = new Map();
    for (const row of rows.filter(row => row.phase === 'trial')) {
      const key = JSON.stringify([row.model, row.case_id, row.seed]);
      if (trials.has(key) || models.get(row.model)?.model_sha256 !== row.model_sha256) throw new Error('Invalid trial identity.');
      trials.set(key, row);
    }
    const expected = header.names.length * header.cases.length * header.seeds.length;
    if (trials.size !== expected || header.names.some(model => header.cases.some(id => header.seeds.some(seed =>
      !trials.has(JSON.stringify([model, id, seed])))))) throw new Error('Incomplete trial matrix.');
    return { header, models, trials };
  };
  const a = inspect(left), b = inspect(right);
  for (const field of ['suite', 'names', 'seeds', 'cases', 'product_sha256', 'evaluator_sha256', 'config_sha256',
    'corpus_sha256', 'contracts_sha256', 'prompt_variant', 'generation_policy', 'max_workflow_roles']) {
    if (JSON.stringify(a.header[field]) !== JSON.stringify(b.header[field])) throw new Error('Conditions differ: ' + field);
  }
  if (a.header.profile_policy === b.header.profile_policy) throw new Error('Distinct profiles are required.');
  for (const [name, model] of a.models) {
    const other = b.models.get(name);
    if (model.model_sha256 !== other?.model_sha256 || model.executable_sha256 !== other?.executable_sha256) {
      throw new Error('Model or executable differs: ' + name);
    }
  }
  const summarize = (run, model) => {
    const rows = [...run.trials.values()].filter(row => row.model === model);
    const sum = fn => rows.reduce((n, row) => n + fn(row), 0);
    return { trials: rows.length, exact_roles: sum(row => Number(row.installed?.exact === true)),
      answers: sum(row => Number(typeof row.answer === 'string' && Boolean(row.answer.trim()))),
      errors: sum(row => Number(Boolean(row.code))), calls: sum(row => row.calls), elapsed_ms: sum(row => row.elapsed_ms),
      prompt_tokens: sum(row => row.usage?.prompt_tokens ?? 0), completion_tokens: sum(row => row.usage?.completion_tokens ?? 0),
      missing_usage: sum(row => row.usage?.missing ?? 1) };
  };
  return { profiles: [a.header.profile_policy, b.header.profile_policy],
    models: Object.fromEntries(a.header.names.map(name => [name, [summarize(a, name), summarize(b, name)]])),
    answers: [a, b].map(run => [...run.trials.values()].map(({ model, case_id, seed, answer, code, installed }) =>
      ({ model, case_id, seed, answer, code, installed }))) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [left, right, option] = process.argv.slice(2);
  if (!left || !right || (option !== undefined && option !== '--answers')) throw new Error('Specify two ledgers and optional --answers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  const result = compareAdaptiveWorkflow(await load(left), await load(right));
  if (!option) delete result.answers;
  console.log(JSON.stringify(result, null, 2));
}
