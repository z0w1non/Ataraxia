import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { coreLongHistoryCases } from './core-history-cases.js';
import { corePrimaryCases } from './core-primary-cases.js';
import { checkCoreAnswerFacts, coreAnswerQualityCases } from './core-answer-quality-cases.js';

const longHistoryChecks = new Map(coreLongHistoryCases().map(item => [item.key, item.factChecks]));
const answerChecks = new Map(['dev', 'confirm'].flatMap(split => coreAnswerQualityCases(split))
  .map(item => [item.key, { checks: item.checks, allowedNumbers: item.allowedNumbers }]));
const primaryChecks = new Map(['dev', 'holdout'].flatMap(split => corePrimaryCases(split))
  .map(item => [item.key, item.factChecks]));
function factCheck(row, suite) {
  const checks = suite === 'history_long' ? longHistoryChecks.get(row.case_id)
    : suite?.startsWith('answer_') ? answerChecks.get(row.case_id)
      : suite?.startsWith('primary_') ? primaryChecks.get(row.case_id) : undefined;
  if (checks) return checkCoreAnswerFacts(row.answer, checks.checks, checks.allowedNumbers);
  return typeof row.fact_check === 'boolean' ? row.fact_check : null;
}

export function compareCoreAnswerQuality(baseline, candidate, { allowProductDifference = false, allowExperimentDifference = false } = {}) {
  function inspect(rows) {
    const header = rows[0];
    if (header?.phase !== 'start' || !/^(?:(?:answer|scenario)_|primary_(?:dev|holdout)$|history_(?:long|ops|style|order)$)/u.test(header.suite ?? '') || rows.at(-1)?.phase !== 'complete') {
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
    'corpus_sha256', 'contracts_sha256', 'profile_policy', 'generation_policy', 'max_workflow_roles',
    'retry_seed_policy', 'use_model_profile', 'core_schema_variant', 'reporter_variant', 'prompt_variant', 'evaluation_temperature', 'role_temperatures', 'workspace_policy', 'backend', 'max_calls', 'answer_review_batch_size']) {
    if (field === 'product_sha256' && allowProductDifference) continue;
    if (allowExperimentDifference && ['core_schema_variant', 'reporter_variant', 'prompt_variant', 'evaluation_temperature', 'role_temperatures', 'answer_review_batch_size'].includes(field)) continue;
    if (JSON.stringify(a.header[field]) !== JSON.stringify(b.header[field])) throw new Error('Conditions differ: ' + field);
  }
  for (const [name, model] of a.models) {
    if (model.model_sha256 !== b.models.get(name)?.model_sha256 || model.executable_sha256 !== b.models.get(name)?.executable_sha256
        || model.gpu_layers !== b.models.get(name)?.gpu_layers) {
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
    return { trials: rows.length, answers: answers.length, fact_pass: rows.filter(row => factCheck(row, run.header.suite) === true).length,
      fact_fail: rows.filter(row => factCheck(row, run.header.suite) === false).length, errors: rows.filter(row => row.code).length,
      mean_answer_chars: answers.length ? Math.round(answers.reduce((sum, row) => sum + row.answer.length, 0) / answers.length) : null,
      ...(categories ? { categories } : {}) };
  }
  return Object.fromEntries(a.header.names.map(name => [name, [summarize(a, name), summarize(b, name)]]));
}

// 全シードでの安定性と対応試行の変化を分ける。事実採点のない回答は事実成功に含めない。
export function summarizePairedAnswerTrials(baseline, candidate, options) {
  compareCoreAnswerQuality(baseline, candidate, options);
  const { names, cases, seeds } = baseline[0];
  if (seeds.length < 3 || new Set(seeds).size !== seeds.length) throw new Error('At least three distinct seeds are required.');
  const index = rows => new Map(rows.filter(row => row.phase === 'trial')
    .map(row => [JSON.stringify([row.model, row.case_id, row.seed]), row]));
  const left = index(baseline), right = index(candidate);
  const outcome = row => ({ answered: typeof row.answer === 'string', fact: factCheck(row, baseline[0].suite) });
  return Object.fromEntries(names.map(model => {
    const groups = cases.map(caseId => {
      const pairs = seeds.map(seed => {
        const key = JSON.stringify([model, caseId, seed]);
        return { seed, baseline: outcome(left.get(key)), candidate: outcome(right.get(key)) };
      });
      const stable = side => ({
        answered: pairs.every(pair => pair[side].answered),
        fact: pairs.every(pair => pair[side].fact === true),
      });
      return { case_id: caseId, baseline: stable('baseline'), candidate: stable('candidate'), pairs };
    });
    const pairs = groups.flatMap(group => group.pairs);
    const summarize = side => ({
      stable_answers: groups.filter(group => group[side].answered).length,
      stable_fact_pass: groups.filter(group => group[side].fact).length,
      answers: pairs.filter(pair => pair[side].answered).length,
      fact_pass: pairs.filter(pair => pair[side].fact === true).length,
      fact_fail: pairs.filter(pair => pair[side].fact === false).length,
      fact_unscored: pairs.filter(pair => pair[side].fact === null).length,
    });
    const cost = lookup => {
      const rows = cases.flatMap(caseId => seeds.map(seed => lookup.get(JSON.stringify([model, caseId, seed]))));
      const total = field => rows.every(row => Number.isFinite(row[field]))
        ? rows.reduce((sum, row) => sum + row[field], 0) : null;
      const errors = {};
      for (const row of rows) if (row.code) errors[row.code] = (errors[row.code] ?? 0) + 1;
      return { calls: total('calls'), elapsed_ms: total('elapsed_ms'), errors };
    };
    return [model, { baseline: { ...summarize('baseline'), ...cost(left) },
      candidate: { ...summarize('candidate'), ...cost(right) }, cases: groups }];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const allowProductDifference = args.includes('--allow-product-difference');
  const allowExperimentDifference = args.includes('--allow-experiment-difference');
  const detail = args.includes('--detail');
  const [left, right] = args.filter(arg => !['--allow-product-difference', '--allow-experiment-difference', '--detail'].includes(arg));
  if (!left || !right) throw new Error('Specify two answer evaluation ledgers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  const baseline = await load(left), candidate = await load(right);
  const compare = detail ? summarizePairedAnswerTrials : compareCoreAnswerQuality;
  console.log(JSON.stringify(compare(baseline, candidate, { allowProductDifference, allowExperimentDifference }), null, 2));
}
