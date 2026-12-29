import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditCoreMultiseed } from './audit-core-multiseed.js';

// 保存済みの独立試行から、工程列の過半数一致が得られるかを調べる。
export function analyzeCoreConsensus(lines) {
  const audit = auditCoreMultiseed(lines);
  if (!audit.complete || lines[0].seeds.length !== 3) throw new TypeError('Complete three-seed Core ledger required.');
  const groups = Map.groupBy(lines.filter(row => row.phase === 'trial'), row => JSON.stringify([row.model, row.case_id]));
  const result = { groups: groups.size, single_exact: 0, consensus_exact: 0, unanimous_exact: 0, no_majority: 0 };
  for (const rows of groups.values()) {
    if (rows.length !== 3 || rows.some(row => JSON.stringify(row.expected) !== JSON.stringify(rows[0].expected))) {
      throw new TypeError('Inconsistent Core consensus group.');
    }
    const counts = new Map();
    for (const row of rows) {
      result.single_exact += Number(row.installed?.exact === true);
      if (!Array.isArray(row.installed_roles)) continue;
      const key = JSON.stringify(row.installed_roles);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const winner = [...counts].find(([, count]) => count >= 2);
    if (!winner) { result.no_majority++; continue; }
    if (winner[0] === JSON.stringify(rows[0].expected)) {
      result.consensus_exact++;
      if (winner[1] === 3) result.unanimous_exact++;
    }
  }
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const file = process.argv[2];
  if (process.argv.length !== 3 || !/^core-multiseed-[a-f0-9-]{36}\.jsonl$/u.test(path.basename(file))) {
    throw new Error('Specify a Core multiseed ledger.');
  }
  const lines = (await readFile(file, 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  console.log(JSON.stringify(analyzeCoreConsensus(lines)));
}
