import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { negativeRoleCases } from './negative-role-quality-cases.js';

// 同じ実行内で両側を試した組だけを対応付ける。無効な応答も残す。
const files = ['approved-remaining-role-pairs', 'renewed-remaining-role-pairs', 'retry-invalid-role-pairs'];
// 同じ実行の両側を一組とし、欠測と無効を成功に含めない。
export function summarizeRoleCaseRepetitions(runs, roleIds = Object.keys(negativeRoleCases)) {
  const pairs = new Map(), models = ['gemma', 'qwen', 'huihui'];
  for (const { name, lines } of runs) {
    const current = new Map();
    for (const row of lines.filter(line => line.phase === 'paired_role' && roleIds.includes(line.role))) {
      const kind = row.case_kind ?? 'positive';
      if (!models.includes(row.model) || !['positive', 'negative'].includes(kind)
          || ![0, 1, 2].includes(row.round) || !['baseline', 'candidate'].includes(row.variant)
          || typeof row.valid !== 'boolean' || typeof row.passed !== 'boolean' || (row.passed && !row.valid)) {
        throw new Error('Invalid role case result.');
      }
      const key = [row.model, row.role, kind, row.round].join(':');
      const pair = current.get(key) ?? {};
      if (pair[row.variant]) throw new Error('Duplicate role case result.');
      pair[row.variant] = row;
      current.set(key, pair);
    }
    for (const [key, pair] of current) {
      if (pair.baseline && pair.candidate) pairs.set(key, { ...pair, source: name });
    }
  }
  const groups = [];
  for (const role of roleIds) for (const model of models) {
    const cases = {};
    for (const kind of ['positive', 'negative']) {
      const samples = [0, 1, 2].map(round => pairs.get([model, role, kind, round].join(':')));
      const valid = samples.filter(pair => pair?.baseline.valid && pair?.candidate.valid);
      const variants = {};
      for (const variant of ['baseline', 'candidate']) {
        const metrics = Object.fromEntries(['elapsed_ms', 'calls', 'input_tokens', 'generated_tokens'].map(field => {
          const values = valid.map(pair => pair[variant].metrics?.[field]);
          return [field, values.length === 3 && values.every(value => Number.isSafeInteger(value) && value >= 0)
            ? values.sort((a, b) => a - b)[1] : null];
        }));
        variants[variant] = { passed: valid.filter(pair => pair[variant].passed).length, metrics };
      }
      cases[kind] = { recorded: samples.filter(Boolean).length, valid_pairs: valid.length, ...variants };
    }
    groups.push({ role, model, complete: Object.values(cases).every(item => item.valid_pairs === 3), cases });
  }
  return { groups, complete_groups: groups.filter(group => group.complete).length,
    limitation: '語群による限定採点。負例の誤検出と文脈削減の判断には追加確認を要する。' };
}
export function summarizeRenewedRolePairs(runs) {
const selected = new Map();
for (const { name, lines } of runs) {
  const run = new Map();
  for (const row of lines.filter(row => row.phase === 'paired_role')) {
    const key = [row.model, row.role, row.round].join(':');
    const pair = run.get(key) ?? {};
    if (pair[row.variant]) throw new Error('重複した比較結果です。');
    pair[row.variant] = row;
    run.set(key, pair);
  }
  for (const [key, pair] of run) {
    if (pair.baseline && pair.candidate) selected.set(key, { ...pair, source: name });
  }
}
const roles = new Map();
for (const pair of selected.values()) {
  const id = pair.candidate.role;
  const result = roles.get(id) ?? { pairs: 0, valid_pairs: 0, baseline_passed: 0, candidate_passed: 0, failures: [] };
  result.pairs++;
  if (pair.baseline.valid && pair.candidate.valid) {
    result.valid_pairs++;
    result.baseline_passed += Number(pair.baseline.passed);
    result.candidate_passed += Number(pair.candidate.passed);
  } else {
    result.failures.push({ model: pair.candidate.model, baseline: pair.baseline.code ?? null, candidate: pair.candidate.code ?? null });
  }
  roles.set(id, result);
}
return { pairs: selected.size, valid_pairs: [...roles.values()].reduce((sum, role) => sum + role.valid_pairs, 0),
  roles: Object.fromEntries(roles), limitation: '各モデル1課題・1反復の限定採点。既定有効化の判断には不足。' };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const full = process.argv[2] === '--full';
  const selectedFiles = full ? ['approved-paired-role-evaluation', ...files] : files;
  const runs = await Promise.all(selectedFiles.map(async name => ({ name,
    lines: (await readFile('runtime/' + name + '.jsonl', 'utf8')).trim().split(/\r?\n/u).map(JSON.parse) })));
  if (full) {
    const partial = [];
    for (const name of ['unmeasured-role-cases', 'unmeasured-role-cases-resume']) {
      try {
        const lines = (await readFile('runtime/' + name + '.jsonl', 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
        partial.push(...lines.filter(row => !(row.role === 'tester' && row.case_kind === 'positive')));
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    runs.push({ name: 'continued-unmeasured-role-cases', lines: partial });
  }
  console.log(JSON.stringify(full ? summarizeRoleCaseRepetitions(runs) : summarizeRenewedRolePairs(runs), null, 2));
}
