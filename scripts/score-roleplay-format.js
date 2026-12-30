import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { compileRoleplayFormat, matchesRoleplayOrder } from '../src/domain/roleplay-presentation.js';
import { expectedRoleplayOrder } from './core-roleplay-order-cases.js';

// 合成ケースで指定した区切りの構造だけを検査する。口調や意味の採点は別途行う。
const expectations = [
  { dialogue: ['「', '」'], narration: 'none' },
  { dialogue: null, narration: 'none' },
  { dialogue: ['「', '」'], narration: 'star' },
  { dialogue: ['「', '」'], narration: 'plain' },
  { dialogue: null, narration: 'none' },
  { dialogue: null, narration: 'none' },
  { dialogue: ['「', '」'], narration: 'none' },
  { dialogue: ['「', '」'], narration: 'none' },
  { dialogue: ['"', '"'], narration: 'star' },
  { dialogue: ['「', '」'], narration: 'optional-star' },
  { dialogue: ['「', '」'], narration: 'none' },
  { dialogue: ['「', '」'], narration: 'star' },
  { dialogue: null, narration: 'none' },
  { dialogue: ['"', '"'], narration: 'none' },
  { dialogue: null, narration: 'none' },
  { dialogue: ['「', '」'], narration: 'plain' },
];

export function expectedRoleplayFormat(index) { return expectations[index]; }

export function checkRoleplayFormat(text, expectation) {
  if (typeof text !== 'string' || !text.trim() || !expectation) return false;
  const { dialogue, narration } = expectation;
  let rest = text.trim(), dialogueCount = 0, narrationCount = 0, outside = '';
  while (rest.length) {
    if (dialogue && rest.startsWith(dialogue[0])) {
      const end = rest.indexOf(dialogue[1], dialogue[0].length);
      if (end < 0 || !rest.slice(dialogue[0].length, end).trim()) return false;
      dialogueCount++; rest = rest.slice(end + dialogue[1].length);
    } else if (rest.startsWith('*')) {
      const end = rest.indexOf('*', 1);
      if (end < 0 || !rest.slice(1, end).trim()) return false;
      narrationCount++; rest = rest.slice(end + 1);
    } else {
      outside += rest[0]; rest = rest.slice(1);
    }
  }
  if (dialogue && !dialogueCount) return false;
  if (!dialogue && /[「」『』“”"]/u.test(text)) return false;
  if (narration === 'star') return narrationCount > 0 && !outside.trim();
  if (narration === 'optional-star') return !outside.trim();
  if (narration === 'plain') return narrationCount === 0 && Boolean(outside.trim());
  return narrationCount === 0 && (dialogue ? !outside.trim() : Boolean(outside.trim()));
}

// 合成ケースの期待値を使い、解釈と描画結果の不一致を分けて測る。
export function assessRoleplayStages(row, expectation) {
  let format = row.style_trace?.findLast(entry => entry.role === 'format')?.format;
  if (format && Object.hasOwn(format, 'dialogue_prefix')) {
    try { format = compileRoleplayFormat(format); } catch { format = undefined; }
  }
  const dialogue = expectation?.dialogue;
  const dialogueTemplate = dialogue ? dialogue[0] + '{text}' + dialogue[1] : '{text}';
  const narration = expectation?.narration;
  const narrationTemplate = narration === 'star' || narration === 'optional-star' ? '*{text}*' : '{text}';
  const policyMatches = narration === 'none' ? format?.narration_policy !== 'required'
    : narration === 'optional-star' ? format?.narration_policy !== 'forbidden' : format?.narration_policy === 'required';
  const plan = !format || !expectation ? 'unavailable'
    : format.dialogue_template === dialogueTemplate && format.dialogue_policy === 'required'
      && (narration === 'none' || format.narration_template === narrationTemplate) && policyMatches ? 'match' : 'mismatch';
  const answer = typeof row.answer !== 'string' || !row.answer.trim() ? 'missing'
    : checkRoleplayFormat(row.answer, expectation) ? 'match' : 'mismatch';
  return { plan, answer };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const records = (await readFile(process.argv[2], 'utf8')).trim().split('\n').map(JSON.parse);
  const scores = new Map();
  for (const row of records.filter(row => row.phase === 'trial' && row.case_id?.startsWith('roleplay-order:'))) {
    const index = Number(row.case_id.split(':')[1]);
    const score = scores.get(row.model) ?? { passed: 0, trials: 0, missing: 0, failed: [] };
    const segments = row.style_trace?.findLast(entry => entry.role === 'answer')?.presentation?.segments;
    const ok = Boolean(row.answer) && matchesRoleplayOrder(segments?.map(segment => segment.kind), expectedRoleplayOrder(index));
    score.trials++; if (ok) score.passed++; else score.failed.push(index);
    if (!row.answer || !segments?.length) score.missing = (score.missing ?? 0) + 1;
    scores.set(row.model, score);
  }
  for (const row of records.filter(row => row.phase === 'trial' && row.case_id?.startsWith('roleplay-format:'))) {
    const index = Number(row.case_id.split(':')[1]);
    const score = scores.get(row.model) ?? { passed: 0, trials: 0, failed: [], stages: {} };
    const ok = checkRoleplayFormat(row.answer, expectations[index]);
    score.trials++; if (ok) score.passed++; else score.failed.push(index);
    const stages = assessRoleplayStages(row, expectations[index]);
    const key = `plan:${stages.plan}/answer:${stages.answer}`;
    score.stages[key] = (score.stages[key] ?? 0) + 1;
    scores.set(row.model, score);
  }
  console.log(JSON.stringify(Object.fromEntries(scores), null, 2));
}
