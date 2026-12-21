import { readFile } from 'node:fs/promises';
import { evaluateWorkflowOutcome } from '../src/domain/workflow-outcome-evaluation.js';

// 採点票は入力から受け取らず、事前に固定した合成ケースを使用する。
try {
  if (process.argv.slice(2).join(' ') !== '--stdin') throw new TypeError('引数には --stdin を指定してください。');
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 1_048_576) throw new RangeError('合成証拠の入力が上限を超えました。');
  }
  const observations = JSON.parse(input);
  const rubric = JSON.parse(await readFile(new URL('../tests/data/workflow-outcome-rubrics.json', import.meta.url), 'utf8'));
  if (!Array.isArray(observations) || observations.some((entry) => !entry || typeof entry.id !== 'string'
      || !rubric.cases.some(({ id }) => id === entry.id))
      || new Set(observations.map(({ id }) => id)).size !== observations.length) {
    throw new TypeError('合成証拠のケース指定が不正です。');
  }
  const cases = rubric.cases.map((item) => evaluateWorkflowOutcome(item,
    observations.find(({ id }) => id === item.id) ?? {}));
  console.log(JSON.stringify({ schema_version: 1, review: rubric.review, cases }));
  process.exitCode = cases.some(({ status }) => status === 'missing_evidence') ? 2 : cases.every(({ passed }) => passed) ? 0 : 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
