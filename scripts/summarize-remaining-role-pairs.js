import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// 中断時も実測した組と未測定の組を区別する。
export function summarizeRemainingRolePairs(lines) {
  if (lines[0]?.phase !== 'start' || !Number.isSafeInteger(lines[0].limit)) throw new Error('台帳の開始記録が不正です。');
  const requests = lines.filter(line => line.phase === 'request');
  const responses = lines.filter(line => line.phase === 'response');
  if (requests.length > lines[0].limit || requests.some((line, index) => line.number !== index + 1)
      || responses.some((line, index) => line.number !== index + 1)) throw new Error('依頼記録が不正です。');
  const groups = new Map();
  for (const line of lines.filter(item => item.phase === 'paired_role')) {
    if (!['gemma', 'qwen', 'huihui'].includes(line.model) || !['baseline', 'candidate'].includes(line.variant)
        || typeof line.role !== 'string' || typeof line.valid !== 'boolean' || typeof line.passed !== 'boolean'
        || (line.passed && !line.valid)) throw new Error('比較記録が不正です。');
    const key = [line.model, line.role, line.round].join(':');
    const group = groups.get(key) ?? { model: line.model, role: line.role, round: line.round, baseline_role: line.baseline_role };
    if (group[line.variant]) throw new Error('比較記録が重複しています。');
    group[line.variant] = { valid: line.valid, passed: line.passed, metrics: line.metrics ?? null };
    groups.set(key, group);
  }
  return { complete: lines.at(-1)?.phase === 'complete', requests: requests.length, responses: responses.length,
    expected_variants: lines[0].limit, completed_pairs: [...groups.values()].filter(group => group.baseline && group.candidate).length,
    groups: [...groups.values()] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const lines = (await readFile(process.argv[2], 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  process.stdout.write(JSON.stringify(summarizeRemainingRolePairs(lines), null, 2) + '\n');
}
