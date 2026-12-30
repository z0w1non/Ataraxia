import { createHash, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { corePrimaryCases } from './core-primary-cases.js';
import { compareCorePrimary } from './compare-core-primary.js';

// 合成回答の出所を伏せた対比較票を作り、対応表は別に保存する。
export function prepareCorePrimaryReview(baseline, candidate, { seed, ...options } = {}) {
  compareCorePrimary(baseline, candidate, options);
  const { suite, names, cases, seeds } = baseline[0];
  if (seed !== undefined && !seeds.includes(seed)) throw new Error('Unknown seed.');
  const definitions = new Map(corePrimaryCases(suite === 'primary_dev' ? 'dev' : 'holdout').map(item => [item.key, item]));
  const index = rows => new Map(rows.filter(row => row.phase === 'trial')
    .map(row => [JSON.stringify([row.model, row.case_id, row.seed]), row]));
  const left = index(baseline), right = index(candidate), sheet = [], key = [];
  for (const model of names) for (const caseId of cases) for (const currentSeed of seeds) {
    if (seed !== undefined && currentSeed !== seed) continue;
    const identity = JSON.stringify([model, caseId, currentSeed]);
    const digest = createHash('sha256').update(identity).digest('hex');
    const swapped = Number.parseInt(digest.slice(-2), 16) % 2 === 1;
    const item = definitions.get(caseId);
    const present = row => ({ answer: row.answer ?? null, roles: row.installed_roles ?? null, error: row.code ?? null });
    const a = present(left.get(identity)), b = present(right.get(identity));
    sheet.push({ id: digest.slice(0, 20), request: item.goal, history: item.conversationMessages,
      conditions: item.config, rubric: item.rubric, A: swapped ? b : a, B: swapped ? a : b,
      review: { A: null, B: null, notes: '' } });
    key.push({ id: digest.slice(0, 20), model, case_id: caseId, seed: currentSeed, A: swapped ? 'candidate' : 'baseline',
      B: swapped ? 'baseline' : 'candidate' });
  }
  return { sheet, key };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [left, right, seedText] = process.argv.slice(2);
  if (!left || !right) throw new Error('Specify baseline, candidate and optionally a seed.');
  const load = async file => (await readFile(file, 'utf8')).trim().split(String.fromCharCode(10)).map(JSON.parse);
  const result = prepareCorePrimaryReview(await load(left), await load(right), {
    seed: seedText === undefined ? undefined : Number(seedText), allowExperimentDifference: true, allowProductDifference: true,
  });
  const id = randomUUID(), base = path.resolve('runtime', 'core-review-' + id);
  await writeFile(base + '.json', JSON.stringify(result.sheet, null, 2), { flag: 'wx' });
  await writeFile(base + '-key.json', JSON.stringify(result.key, null, 2), { flag: 'wx' });
  console.log(JSON.stringify({ sheet: base + '.json', key: base + '-key.json', pairs: result.sheet.length }));
}
