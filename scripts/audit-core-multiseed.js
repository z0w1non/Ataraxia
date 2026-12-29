import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { summarizeCoreTrials } from './core-multiseed-cases.js';

// 開始時の全組合せを基準にし、記録が一件もない組も欠測として数える。
export function auditCoreMultiseed(lines) {
  const start = lines[0];
  if (start?.phase !== 'start' || !Array.isArray(start.names) || !Array.isArray(start.cases)
      || !Array.isArray(start.seeds) || new Set(start.names).size !== start.names.length
      || new Set(start.cases).size !== start.cases.length) throw new TypeError('Invalid Core ledger header.');
  const rows = lines.filter(row => row.phase === 'trial');
  const summary = summarizeCoreTrials(rows, start.seeds);
  const identity = new Map();
  for (const row of rows) {
    if (!start.names.includes(row.model) || !start.cases.includes(row.case_id)
        || !/^[a-f0-9]{64}$/u.test(row.model_sha256) || (identity.has(row.model) && identity.get(row.model) !== row.model_sha256)) {
      throw new TypeError('Invalid Core ledger trial identity.');
    }
    identity.set(row.model, row.model_sha256);
  }
  const expected = start.names.length * start.cases.length * start.seeds.length;
  const byModel = start.names.map(model => {
    const selected = rows.filter(row => row.model === model);
    return { model, ...summarizeCoreTrials(selected, start.seeds), expected: start.cases.length * start.seeds.length,
      failures: selected.filter(row => !row.installed?.exact).map(row => ({ case_id: row.case_id, seed: row.seed,
        expected: row.expected, roles: row.installed_roles, code: row.code })) };
  });
  return { complete: lines.at(-1)?.phase === 'complete' && rows.length === expected,
    expected, missing: expected - rows.length, ...summary, by_model: byModel };
}

// 同じモデル・課題・シードの記録だけを対にし、欠測は改善数に含めない。
export function compareCoreMultiseed(baseline, candidate) {
  const left = baseline[0], right = candidate[0];
  const audits = [auditCoreMultiseed(baseline), auditCoreMultiseed(candidate)];
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const variants = ['baseline', 'compact', 'guided', 'decision', 'reviewed', 'japanese', 'per_role', 'outcome', 'last_goal', 'catalog_only', 'independent', 'answer_boundary', 'demonstrated', 'expanded', 'bilingual', 'role_id'];
  const policies = ['product', 'configured', 'candidate', 'greedy'];
  const leftPolicy = left.generation_policy ?? 'candidate', rightPolicy = right.generation_policy ?? 'candidate';
  const changes = Number(left.prompt_variant !== right.prompt_variant) + Number(leftPolicy !== rightPolicy);
  if (!variants.includes(left.prompt_variant) || !variants.includes(right.prompt_variant)
      || !policies.includes(leftPolicy) || !policies.includes(rightPolicy) || changes !== 1
      || !['names', 'cases', 'seeds', 'suite', 'corpus_sha256', 'contracts_sha256', 'candidate_sha256', 'evaluator_sha256', 'product_sha256', 'config_sha256', 'max_workflow_roles']
        .every(key => left[key] !== undefined && equal(left[key], right[key]))) {
    throw new TypeError('Core comparison conditions differ.');
  }
  const modelIdentities = lines => {
    const identities = new Map();
    for (const row of lines.filter(row => row.phase === 'model_start')) {
      if (identities.has(row.name) || !left.names.includes(row.name)
          || !/^[a-f0-9]{64}$/u.test(row.model_sha256) || !/^[a-f0-9]{64}$/u.test(row.executable_sha256)) {
        throw new TypeError('Invalid Core comparison model identity.');
      }
      identities.set(row.name, [row.model_sha256, row.executable_sha256]);
    }
    return identities;
  };
  const first = modelIdentities(baseline), second = modelIdentities(candidate);
  for (const name of left.names) {
    if (!first.has(name) || !second.has(name) || !equal(first.get(name), second.get(name))) {
      throw new TypeError('Core comparison model identity differs or is missing.');
    }
  }
  const index = lines => new Map(lines.filter(row => row.phase === 'trial').map(row => {
    const identity = first.get(row.model);
    if (!identity || row.model_sha256 !== identity[0]) throw new TypeError('Core trial model identity differs.');
    return [JSON.stringify([row.model, row.case_id, row.seed]), row];
  }));
  const a = index(baseline), b = index(candidate);
  const counts = { improved: 0, regressed: 0, both_exact: 0, neither_exact: 0, missing_pairs: 0 };
  const byModel = left.names.map(model => {
    const result = { model, ...counts };
    for (const caseId of left.cases) for (const seed of left.seeds) {
      const key = JSON.stringify([model, caseId, seed]);
      if (!a.has(key) || !b.has(key)) { result.missing_pairs++; continue; }
      const before = a.get(key).installed?.exact === true, after = b.get(key).installed?.exact === true;
      result[before ? (after ? 'both_exact' : 'regressed') : (after ? 'improved' : 'neither_exact')]++;
    }
    return result;
  });
  return { complete: audits.every(audit => audit.complete), by_model: byModel };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  if (![3, 4].includes(process.argv.length) || process.argv.slice(2).some(file => !/^core-multiseed-[a-f0-9-]{36}\.jsonl$/u.test(path.basename(file)))) {
    throw new Error('Specify one Core multiseed ledger or baseline and candidate ledgers.');
  }
  const ledgers = await Promise.all(process.argv.slice(2).map(async file =>
    (await readFile(file, 'utf8')).trim().split(/\r?\n/u).map(JSON.parse)));
  console.log(JSON.stringify(ledgers.length === 2 ? compareCoreMultiseed(...ledgers) : auditCoreMultiseed(ledgers[0]), null, 2));
}
