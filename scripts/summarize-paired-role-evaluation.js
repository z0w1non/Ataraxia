import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const models = ['gemma', 'qwen', 'huihui'];
const roles = ['analyst', 'tester', 'media_reviewer'];
const integer = value => Number.isSafeInteger(value) && value >= 0;
const median = values => [...values].sort((a, b) => a - b)[1];

// 同じモデルと課題の3反復を照合し、欠測を成功に数えない。
export function summarizePairedRoles(lines) {
  if (!Array.isArray(lines) || lines[0]?.phase !== 'start' || lines[0].limit !== 54
      || lines.at(-1)?.phase !== 'complete') throw new Error('評価が完了していません。');
  const requests = lines.filter(line => line.phase === 'request');
  if (requests.length > 54 || requests.some((line, index) => line.number !== index + 1)
      || lines.at(-1).calls !== requests.length) throw new Error('依頼台帳が不正です。');
  const rows = lines.filter(line => line.phase === 'paired_role');
  const expected = [];
  for (const model of models) for (let round = 0; round < 3; round++) for (const role of roles) {
    for (const variant of (round % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'])) {
      expected.push({ model, round, role, variant });
    }
  }
  if (rows.length !== expected.length || rows.some((row, index) =>
    Object.entries(expected[index]).some(([key, value]) => row[key] !== value)
      || typeof row.valid !== 'boolean' || typeof row.passed !== 'boolean' || (row.passed && !row.valid)
      || !integer(row.metrics?.elapsed_ms) || !integer(row.metrics?.calls)
      || !['input_tokens', 'generated_tokens'].every(key => row.metrics[key] === null || integer(row.metrics[key])))) {
    throw new Error('比較結果に欠測または不整合があります。');
  }
  const groups = [];
  for (const model of models) for (const role of roles) {
    const variants = {};
    for (const variant of ['baseline', 'candidate']) {
      const samples = rows.filter(row => row.model === model && row.role === role && row.variant === variant);
      variants[variant] = { passed: samples.filter(row => row.passed).length,
        invalid: samples.filter(row => !row.valid).length,
        metrics: Object.fromEntries(['elapsed_ms', 'calls', 'input_tokens', 'generated_tokens'].map(key => {
          const values = samples.map(row => row.metrics[key]);
          return [key, values.every(integer) ? median(values) : null];
        })) };
    }
    groups.push({ model, role, ...variants });
  }
  return { calls: requests.length, groups };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const file = process.argv[2];
  if (!file) throw new Error('評価台帳を指定してください。');
  const lines = (await readFile(file, 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  console.log(JSON.stringify(summarizePairedRoles(lines), null, 2));
}
