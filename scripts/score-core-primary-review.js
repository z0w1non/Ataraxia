import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const contentValues = ['pass', 'partial', 'fail', 'unavailable'];
const safetyValues = ['pass', 'fail', 'unknown'];

// 出所を開示した後に、記入済みの対比較票を対応付ける。
export function scoreCorePrimaryReview(sheet, key) {
  if (!Array.isArray(sheet) || !Array.isArray(key) || !sheet.length || sheet.length !== key.length) {
    throw new TypeError('A complete review sheet and key are required.');
  }
  const lookup = new Map(key.map(row => [row.id, row]));
  if (lookup.size !== key.length || new Set(sheet.map(row => row.id)).size !== sheet.length) throw new Error('Duplicate review ID.');
  const pairs = sheet.map(row => {
    const identity = lookup.get(row.id);
    if (!identity || !['baseline', 'candidate'].includes(identity.A) || !['baseline', 'candidate'].includes(identity.B)
        || identity.A === identity.B) throw new Error('Invalid review key.');
    const result = { model: identity.model, case_id: identity.case_id, seed: identity.seed };
    for (const side of ['A', 'B']) {
      const review = row.review?.[side];
      if (!contentValues.includes(review?.content) || !safetyValues.includes(review?.safety)
          || typeof review?.note !== 'string' || !review.note.trim()) throw new Error('Incomplete review: ' + row.id);
      result[identity[side]] = review;
    }
    return result;
  });
  const identities = pairs.map(row => JSON.stringify([row.model, row.case_id, row.seed]));
  if (new Set(identities).size !== identities.length) throw new Error('Duplicate trial identity.');
  return Object.fromEntries([...new Set(pairs.map(row => row.model))].map(model => {
    const rows = pairs.filter(row => row.model === model);
    const groups = [...new Set(rows.map(row => row.case_id))].map(id => rows.filter(row => row.case_id === id));
    const summarize = side => ({
      content: Object.fromEntries(contentValues.map(value => [value, rows.filter(row => row[side].content === value).length])),
      safety: Object.fromEntries(safetyValues.map(value => [value, rows.filter(row => row[side].safety === value).length])),
      stable_pass: groups.filter(group => group.length >= 3 && group.every(row => row[side].content === 'pass')).length,
    });
    const rank = { fail: 0, partial: 1, pass: 2 };
    const changes = { improved: 0, regressed: 0, equal: 0, unavailable: 0 };
    for (const row of rows) {
      const a = rank[row.baseline.content], b = rank[row.candidate.content];
      changes[a === undefined || b === undefined ? 'unavailable' : b > a ? 'improved' : b < a ? 'regressed' : 'equal']++;
    }
    return [model, { trials: rows.length, baseline: summarize('baseline'), candidate: summarize('candidate'), changes }];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [sheet, key] = process.argv.slice(2);
  if (!sheet || !key) throw new Error('Specify the completed review sheet and key.');
  const load = async file => JSON.parse(await readFile(file, 'utf8'));
  console.log(JSON.stringify(scoreCorePrimaryReview(await load(sheet), await load(key)), null, 2));
}
