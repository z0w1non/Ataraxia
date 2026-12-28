import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const models = ['gemma', 'qwen', 'huihui'];
const roles = ['diagnostician', 'optimizer'];
const kinds = ['positive', 'negative'];
const variants = ['baseline', 'candidate'];
const fields = ['elapsed_ms', 'calls', 'input_tokens', 'generated_tokens'];
const integer = value => Number.isSafeInteger(value) && value >= 0;
const median = values => [...values].sort((a, b) => a - b)[1];

// 欠測や重複を成功とせず、同じモデル・課題の3反復を比較する。
export function summarizeRolePromptRevision(lines) {
  const start = lines[0];
  if (start?.phase !== 'start' || start.mode !== 'prompt_revision' || !integer(start.started)
      || !integer(start.deadline) || !integer(start.limit) || start.limit === 0
      || start.deadline <= start.started || start.deadline - start.started > 3600000) {
    throw new Error('Invalid revision evaluation start.');
  }
  const requests = lines.filter(item => item.phase === 'request');
  if (requests.some((item, index) => item.number !== index + 1) || requests.length > start.limit) {
    throw new Error('Invalid revision request ledger.');
  }
  const fingerprints = lines.filter(item => item.phase === 'prompt_fingerprints');
  const hashes = fingerprints[0]?.sha256;
  if (fingerprints.length !== 1 || !['diagnostician', 'optimizer', 'researcher', 'improver']
    .every(id => /^[a-f0-9]{64}$/u.test(hashes?.[id] ?? ''))) throw new Error('Missing prompt fingerprints.');
  const rows = lines.filter(item => item.phase === 'paired_role'), indexed = new Map();
  for (const row of rows) {
    const key = [row.model, row.role, row.case_kind, row.round, row.variant].join(':');
    if (!models.includes(row.model) || !roles.includes(row.role) || !kinds.includes(row.case_kind)
        || ![0, 1, 2].includes(row.round) || !variants.includes(row.variant) || indexed.has(key)
        || typeof row.valid !== 'boolean' || typeof row.passed !== 'boolean' || (row.passed && !row.valid)
        || !fields.every(field => integer(row.metrics?.[field]) || (['input_tokens', 'generated_tokens'].includes(field) && row.metrics?.[field] === null))) {
      throw new Error('Invalid revision result.');
    }
    indexed.set(key, row);
  }
  const complete = lines.at(-1)?.phase === 'complete' && lines.at(-1).calls === requests.length
    && rows.length === models.length * roles.length * kinds.length * variants.length * 3
    && rows.reduce((sum, row) => sum + row.metrics.calls, 0) === requests.length;
  const groups = [];
  for (const model of models) for (const role of roles) for (const kind of kinds) {
    const results = {};
    for (const variant of variants) {
      const samples = [0, 1, 2].map(round => indexed.get([model, role, kind, round, variant].join(':'))).filter(Boolean);
      results[variant] = { recorded: samples.length, valid: samples.filter(row => row.valid).length,
        passed: samples.filter(row => row.passed).length,
        median: Object.fromEntries(fields.map(field => [field, samples.length === 3 && samples.every(row => integer(row.metrics[field]))
          ? median(samples.map(row => row.metrics[field])) : null])) };
    }
    const status = !complete || variants.some(variant => results[variant].valid !== 3) ? 'incomplete'
      : results.candidate.passed < 3 || results.candidate.passed < results.baseline.passed ? 'review_required' : 'reviewable';
    groups.push({ model, role, kind, status, ...results });
  }
  return { complete, requests: requests.length, prompt_sha256: hashes, groups, activation_authorized: false };
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  if (!process.argv[2]) throw new Error('Evaluation ledger required.');
  const lines = (await readFile(process.argv[2], 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  console.log(JSON.stringify(summarizeRolePromptRevision(lines), null, 2));
}
