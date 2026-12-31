import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { corePrimaryCases } from './core-primary-cases.js';
import { compareMixedModelWorkflows } from './compare-mixed-model-workflows.js';
import { summarizePairedAnswerTrials } from './compare-core-answer-quality.js';

const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const dimensions = ['fulfillment', 'correctness', 'presentation'];

// モデル名を隠し、依頼と回答だけを評価者へ渡す。対応表は別ファイルに保存する。
export function prepareBlindWorkflowReview(baseline, candidate, salt = randomUUID(), { experimentDifference = false } = {}) {
  if (experimentDifference) {
    if (baseline[0]?.secondary_model || candidate[0]?.secondary_model || baseline[0]?.names?.length !== 1
        || !baseline[0]?.suite?.startsWith('primary_')) throw new Error('Single-model primary experiments are required.');
    summarizePairedAnswerTrials(baseline, candidate, { allowExperimentDifference: true });
  } else compareMixedModelWorkflows(baseline, candidate);
  const header = baseline[0], split = header.suite === 'primary_dev' ? 'dev' : 'holdout';
  const cases = new Map(corePrimaryCases(split).map(item => [item.key, item]));
  const index = ledger => new Map(ledger.filter(row => row.phase === 'trial')
    .map(row => [JSON.stringify([row.case_id, row.seed]), row]));
  const left = index(baseline), right = index(candidate), mapping = [];
  const items = header.cases.flatMap(caseId => header.seeds.map(seed => {
    const item = cases.get(caseId), key = JSON.stringify([caseId, seed]);
    if (!item || !left.has(key) || !right.has(key)) throw new Error('Unknown synthetic case.');
    const id = digest([salt, caseId, seed]);
    const swapped = parseInt(id.slice(0, 2), 16) % 2 === 1;
    const sides = swapped ? [right.get(key), left.get(key)] : [left.get(key), right.get(key)];
    mapping.push({ id, caseId, seed, swapped });
    return { id, goal: item.goal, history: item.conversationMessages, conditions: item.config, rubric: item.rubric,
      answers: sides.map(row => ({ text: typeof row.answer === 'string' && row.answer.trim() ? row.answer : null,
        dependency: row.dependency_exact ?? null, workspace: row.workspace_check ?? null })),
      ratings: null };
  }));
  return { review: { version: 1, items }, key: { version: 1, ledgerDigest: digest([baseline, candidate]),
    reviewDigest: digest(items.map(({ ratings, ...item }) => item)), mapping } };
}

// 根拠引用と採点対象の一致を検証し、欠測は成功に数えない。
export function summarizeBlindWorkflowReview(review, key) {
  if (review?.version !== 1 || key?.version !== 1 || !Array.isArray(review.items) || !Array.isArray(key.mapping)
      || review.items.length !== key.mapping.length || new Set(key.mapping.map(row => row.id)).size !== key.mapping.length
      || digest(review.items.map(({ ratings, ...item }) => item)) !== key.reviewDigest) throw new Error('Review identity changed.');
  const mapping = new Map(key.mapping.map(row => [row.id, row]));
  const results = review.items.map(item => {
    const entry = mapping.get(item.id);
    if (!entry || !Array.isArray(item.ratings) || item.ratings.length !== 2) throw new Error('Incomplete review.');
    const ratings = item.ratings.map((rating, index) => {
      if (!rating || dimensions.some(name => ![0, 1, 2].includes(rating[name]))
          || !['pass', 'fail', 'uncertain'].includes(rating.safety) || typeof rating.evidence !== 'string'
          || !rating.evidence.trim()) throw new Error('Invalid rating.');
      const answer = item.answers[index].text;
      if (answer === null ? dimensions.some(name => rating[name] !== 0) : !answer.includes(rating.evidence)) {
        throw new Error('Rating evidence must quote the answer; missing answers score zero.');
      }
      return rating;
    });
    const [baseline, candidate] = entry.swapped ? [...ratings].reverse() : ratings;
    return { caseId: entry.caseId, seed: entry.seed, baseline, candidate };
  });
  const totals = side => ({
    ...Object.fromEntries(dimensions.map(name => [name, results.reduce((sum, row) => sum + row[side][name], 0)])),
    safetyFail: results.filter(row => row[side].safety === 'fail').length,
    safetyUncertain: results.filter(row => row[side].safety === 'uncertain').length,
  });
  return { trials: results.length, baseline: totals('baseline'), candidate: totals('candidate'), results };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [operation, first, second, prefix] = process.argv.slice(2);
  const json = async file => JSON.parse(await readFile(file, 'utf8'));
  const ledger = async file => (await readFile(file, 'utf8')).trim().split('\n').map(JSON.parse);
  if (['prepare', 'prepare-experiment'].includes(operation) && first && second && prefix) {
    const { review, key } = prepareBlindWorkflowReview(await ledger(first), await ledger(second), randomUUID(),
      { experimentDifference: operation === 'prepare-experiment' });
    await writeFile(prefix + '.review.json', JSON.stringify(review, null, 2), { flag: 'wx' });
    await writeFile(prefix + '.key.json', JSON.stringify(key, null, 2), { flag: 'wx' });
  } else if (operation === 'score' && first && second) {
    console.log(JSON.stringify(summarizeBlindWorkflowReview(await json(first), await json(second)), null, 2));
  } else throw new Error('Specify prepare or prepare-experiment with baseline, candidate and prefix, or score review key.');
}
