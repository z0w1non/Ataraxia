import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const planStates = ['候補', '承認済み', '実施中', '保留', '検証済み', '完了', '対象外'];
const migrationStates = ['covered', 'partial', 'retired', 'unreviewed'];
const percentage = (numerator, denominator) => denominator ? 100 * numerator / denominator : null;

export function parsePlanProgress(markdown) {
  const section = markdown.match(/^### 現在の進捗\r?\n([\s\S]*?)(?=^#{1,3} |$(?![\s\S]))/m);
  if (!section) throw new Error('現在の進捗節がありません。');
  const states = Object.fromEntries(planStates.map((state) => [state, 0]));
  const ids = new Set();
  const items = [];
  const table = section[1].split(/\r?\n/).filter((line) => line.startsWith('|'));
  if (table.length < 3 || !table[0].includes('優先項目') || !/^\|[\s|:-]+\|$/.test(table[1])) {
    throw new Error('計画の進捗表が不正です。');
  }
  const rows = table.slice(2);
  if (!rows.length) throw new Error('計画の作業単位がありません。');
  for (const row of rows) {
    const match = row.match(/^\|\s*(DEV-\d{3})\s+([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|\s*$/);
    if (!match) throw new Error('計画行の形式または根拠が不正です。');
    const [, id, title, rawState, evidence] = match;
    const state = rawState.trim();
    if (ids.has(id) || !planStates.includes(state) || !evidence.trim()) throw new Error(`計画行が不正です: ${id}`);
    ids.add(id);
    states[state]++;
    items.push({ id, title: title.trim(), state, evidence: evidence.trim() });
  }
  const total = ids.size;
  const applicable = total - states['対象外'];
  const completed = states['完了'];
  return { total, applicable, completed, percent: percentage(completed, applicable), states, items };
}

export function summarizeMigration(cases) {
  if (!Array.isArray(cases)) throw new Error('移行ケースが配列ではありません。');
  const states = Object.fromEntries(migrationStates.map((state) => [state, 0]));
  const ids = new Set();
  for (const entry of cases) {
    if (!entry?.id || ids.has(entry.id) || !migrationStates.includes(entry.audit_state)) {
      throw new Error('移行ケースのIDまたは状態が不正です。');
    }
    ids.add(entry.id);
    states[entry.audit_state]++;
  }
  const total = ids.size;
  const active = total - states.retired;
  return {
    total, active, states,
    dispositionPercent: percentage(states.covered + states.retired, total),
    activeCoveragePercent: percentage(states.covered, active),
  };
}

export function formatProgress(plan, migration) {
  const percent = (value) => value === null ? '対象なし' : `${value.toFixed(1)}%`;
  return [
    '検証対象: Windows（暫定）',
    `統合計画の進捗（作業領域の完了）: ${plan.completed}/${plan.applicable} (${percent(plan.percent)})、対象外 ${plan.states['対象外']}`,
    `計画状態: ${Object.entries(plan.states).map(([state, count]) => `${state} ${count}`).join('、')}`,
    `移行台帳の処置確定: ${migration.states.covered + migration.states.retired}/${migration.total} (${percent(migration.dispositionPercent)})`,
    `移行の現役対応: ${migration.states.covered}/${migration.active} (${percent(migration.activeCoveragePercent)})`,
    `移行状態: ${Object.entries(migration.states).map(([state, count]) => `${state} ${count}`).join('、')}`,
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const plan = parsePlanProgress(readFileSync(resolve(root, 'docs/DEVELOPMENT_PLAN.md'), 'utf8'));
  const migration = summarizeMigration(JSON.parse(readFileSync(resolve(root, 'tests-node/legacy-test-crosswalk.json'), 'utf8')).cases);
  const measuredAt = new Date().toISOString();
  const unresolved = plan.items.filter((item) => !['完了', '対象外'].includes(item.state));
  const report = process.argv.includes('--json')
    ? JSON.stringify({ measuredAt, validationScope: ['Windows'], plan, migration }, null, 2)
    : [
      '算定時点（UTC）: ' + measuredAt,
      formatProgress(plan, migration),
      ...unresolved.map((item) => item.id + ' ' + item.state + ' — ' + item.evidence),
    ].join('\n');
  process.stdout.write(report + '\n');
}
