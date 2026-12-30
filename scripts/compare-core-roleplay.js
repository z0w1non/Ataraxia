import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { compareCoreAnswerQuality } from './compare-core-answer-quality.js';
import { assessRoleplayStages, expectedRoleplayFormat } from './score-roleplay-format.js';
import { expectedRoleplayOrder } from './core-roleplay-order-cases.js';
import { coreRoleplayOperationCases, checkRoleplayOperation } from './core-roleplay-operation-cases.js';
import { matchesRoleplayOrder } from '../src/domain/roleplay-presentation.js';

// 書式、順序、内容の照合を分け、回答なしを不合格回答と区別する。
export function compareCoreRoleplay(baseline, candidate, options) {
  compareCoreAnswerQuality(baseline, candidate, options);
  const { suite, names, cases, seeds } = baseline[0];
  if (!['history_style', 'history_order', 'history_ops'].includes(suite) || seeds.length < 3
      || new Set(seeds).size !== seeds.length) throw new Error('A roleplay suite with three distinct seeds is required.');
  const operations = new Map(coreRoleplayOperationCases().map(item => [item.key, item.operationChecks]));
  const score = row => {
    if (typeof row.answer !== 'string' || !row.answer.trim()) return null;
    const index = Number(row.case_id.split(':')[1]);
    const segments = row.style_trace?.findLast(entry => entry.role === 'answer')?.presentation?.segments;
    if (suite === 'history_style') {
      const expectation = expectedRoleplayFormat(index);
      if (!expectation) throw new Error('Unknown roleplay case: ' + row.case_id);
      return assessRoleplayStages(row, expectation).answer === 'match';
    }
    if (suite === 'history_order') {
      const expectation = expectedRoleplayOrder(index);
      if (!expectation) throw new Error('Unknown roleplay case: ' + row.case_id);
      return Array.isArray(segments) ? matchesRoleplayOrder(segments.map(item => item.kind), expectation) : null;
    }
    const checks = operations.get(row.case_id);
    if (!checks) throw new Error('Unknown roleplay case: ' + row.case_id);
    return checkRoleplayOperation(row.answer, segments, checks)?.passed ?? null;
  };
  const index = rows => new Map(rows.filter(row => row.phase === 'trial')
    .map(row => [JSON.stringify([row.model, row.case_id, row.seed]), row]));
  const left = index(baseline), right = index(candidate);
  return Object.fromEntries(names.map(model => {
    const groups = cases.map(caseId => {
      const pairs = seeds.map(seed => {
        const key = JSON.stringify([model, caseId, seed]);
        return { seed, baseline: score(left.get(key)), candidate: score(right.get(key)) };
      });
      return { case_id: caseId, pairs };
    });
    const pairs = groups.flatMap(group => group.pairs);
    const summarize = side => ({
      pass: pairs.filter(pair => pair[side] === true).length,
      fail: pairs.filter(pair => pair[side] === false).length,
      unavailable: pairs.filter(pair => pair[side] === null).length,
      stable_pass: groups.filter(group => group.pairs.every(pair => pair[side] === true)).length,
    });
    return [model, { baseline: summarize('baseline'), candidate: summarize('candidate'), cases: groups }];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const allowProductDifference = args.includes('--allow-product-difference');
  const allowExperimentDifference = args.includes('--allow-experiment-difference');
  const [left, right] = args.filter(arg => !['--allow-product-difference', '--allow-experiment-difference'].includes(arg));
  if (!left || !right) throw new Error('Specify two roleplay evaluation ledgers.');
  const load = async file => (await readFile(file, 'utf8')).trim().split(String.fromCharCode(10)).map(JSON.parse);
  console.log(JSON.stringify(compareCoreRoleplay(await load(left), await load(right),
    { allowProductDifference, allowExperimentDifference }), null, 2));
}
