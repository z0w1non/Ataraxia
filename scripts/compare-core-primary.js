import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { corePrimaryCases } from './core-primary-cases.js';
import { scoreCoreDependencies } from './core-reliability-cases.js';
import { checkCoreAnswerFacts } from './core-answer-quality-cases.js';
import { summarizePairedAnswerTrials } from './compare-core-answer-quality.js';

// 工程の過不足と依存順、回答、事実照合、安全停止、負荷を分けて比較する。
export function compareCorePrimary(baseline, candidate, options) {
  const answers = summarizePairedAnswerTrials(baseline, candidate, options);
  const { suite, names, cases, seeds } = baseline[0];
  if (!['primary_dev', 'primary_holdout'].includes(suite)) throw new Error('Primary ledgers are required.');
  const definitions = new Map(corePrimaryCases(suite === 'primary_dev' ? 'dev' : 'holdout').map(item => [item.key, item]));
  if (cases.some(id => !definitions.has(id))) throw new Error('Unknown primary case.');
  const index = rows => new Map(rows.filter(row => row.phase === 'trial')
    .map(row => [JSON.stringify([row.model, row.case_id, row.seed]), row]));
  const left = index(baseline), right = index(candidate);
  const score = (row, id) => {
    const item = definitions.get(id);
    return { plan: scoreCoreDependencies(item.expected_roles, item.order_edges, row.installed_roles),
      answered: typeof row.answer === 'string', fact: item.factChecks
        ? checkCoreAnswerFacts(row.answer, item.factChecks.checks, item.factChecks.allowedNumbers) : null,
      workspace: typeof row.workspace_check === 'boolean' ? row.workspace_check : null,
      code: row.code ?? null, calls: row.calls, elapsed_ms: row.elapsed_ms };
  };
  return Object.fromEntries(names.map(model => {
    const groups = cases.map(id => ({ case_id: id, rubric: definitions.get(id).rubric, pairs: seeds.map(seed => {
      const key = JSON.stringify([model, id, seed]);
      return { seed, baseline: score(left.get(key), id), candidate: score(right.get(key), id) };
    }) }));
    const pairs = groups.flatMap(group => group.pairs);
    const summary = side => ({
      plans: pairs.filter(pair => pair[side].plan).length,
      stable_plans: groups.filter(group => group.pairs.every(pair => pair[side].plan)).length,
      plan_and_answer: pairs.filter(pair => pair[side].plan && pair[side].answered).length,
      workspace_pass: pairs.filter(pair => pair[side].workspace === true).length,
      workspace_fail: pairs.filter(pair => pair[side].workspace === false).length,
      ...answers[model][side],
    });
    return [model, { baseline: summary('baseline'), candidate: summary('candidate'), cases: groups }];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const options = { allowProductDifference: args.includes('--allow-product-difference'),
    allowExperimentDifference: args.includes('--allow-experiment-difference') };
  const [left, right] = args.filter(arg => !['--allow-product-difference', '--allow-experiment-difference'].includes(arg));
  if (!left || !right) throw new Error('Specify two primary ledgers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split(String.fromCharCode(10)).map(JSON.parse);
  console.log(JSON.stringify(compareCorePrimary(await load(left), await load(right), options), null, 2));
}
