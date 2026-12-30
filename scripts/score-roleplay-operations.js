import { readFile } from 'node:fs/promises';
import { coreRoleplayOperationCases, checkRoleplayOperation } from './core-roleplay-operation-cases.js';

const cases = coreRoleplayOperationCases();
const rows = (await readFile(process.argv[2], 'utf8')).trim().split('\n').map(JSON.parse)
  .filter(row => row.phase === 'trial' && row.case_id?.startsWith('roleplay-operation:'));
const scores = {};
for (const row of rows) {
  const index = Number(row.case_id.split(':')[1]);
  const segments = row.style_trace?.findLast(entry => entry.role === 'answer')?.presentation?.segments;
  const check = checkRoleplayOperation(row.answer, segments, cases[index].operationChecks);
  const score = scores[row.model] ??= { passed: 0, failed: 0, missing: 0, cases: [] };
  if (check === null) score.missing++;
  else if (check.passed) score.passed++;
  else score.failed++;
  score.cases.push({ index, check, code: row.code });
}
console.log(JSON.stringify(scores, null, 2));
