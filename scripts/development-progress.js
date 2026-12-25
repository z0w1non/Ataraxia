import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseWorkSelectionRules, selectAvailableWork, explainWork } from './development-work-selection.js';

const planStates = ['候補', '承認済み', '実施中', '保留', '検証済み', '完了', '対象外'];
const migrationStates = ['covered', 'partial', 'retired', 'unreviewed'];
const percentage = (numerator, denominator) => denominator ? 100 * numerator / denominator : null;

export function parsePlanProgress(markdown, archive = '') {
  const section = markdown.match(/^### 現在の進捗\r?\n([\s\S]*?)(?=^#{1,3} |$(?![\s\S]))/m);
  if (!section) throw new Error('現在の進捗節がありません。');
  const archived = archive.match(/^### 開発計画の完了・対象外記録\r?\n([\s\S]*?)(?=^#{1,3} |$(?![\s\S]))/m);
  if (archive && !archived) throw new Error('完了・対象外の記録がありません。');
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
    const match = row.match(/^\|\s*(DEV-\d{3,})\s+([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|\s*$/);
    if (!match) throw new Error('計画行の形式または根拠が不正です。');
    const [, id, title, rawState, evidence] = match;
    const state = rawState.trim();
    if (ids.has(id) || !planStates.includes(state) || !evidence.trim()) throw new Error(`計画行が不正です: ${id}`);
    if (archive && ['完了', '対象外'].includes(state)) throw new Error('完了・対象外の行は履歴へ移してください: ' + id);
    ids.add(id);
    states[state]++;
    items.push({ id, title: title.trim(), state, evidence: evidence.trim() });
  }
  if (archived) {
    const past = parsePlanProgress('### 現在の進捗\n' + archived[1]);
    for (const item of past.items) {
      if (!['完了', '対象外'].includes(item.state) || ids.has(item.id)) throw new Error('履歴の計画行が不正です: ' + item.id);
      ids.add(item.id);
      states[item.state]++;
      items.push(item);
    }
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
    `開発計画の進捗（作業領域の完了）: ${plan.completed}/${plan.applicable} (${percent(plan.percent)})、対象外 ${plan.states['対象外']}`,
    `計画状態: ${Object.entries(plan.states).map(([state, count]) => `${state} ${count}`).join('、')}`,
    `移行台帳の処置確定: ${migration.states.covered + migration.states.retired}/${migration.total} (${percent(migration.dispositionPercent)})`,
    `移行の現役対応: ${migration.states.covered}/${migration.active} (${percent(migration.activeCoveragePercent)})`,
    `移行状態: ${Object.entries(migration.states).map(([state, count]) => `${state} ${count}`).join('、')}`,
  ].join('\n');
}

export function parseProgressArguments(args) {
  if (!Array.isArray(args)) throw new TypeError('進捗引数が不正です。');
  const options = { json: false };
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--json' && !options.json) options.json = true;
    else if (arg === '--brief' && !options.brief) options.brief = true;
    else if (arg === '--next' && options.limit === undefined && !options.ids) {
      const value = args[++index];
      if (!/^[1-9]\d?$/u.test(value ?? '') || Number(value) > 50) throw new TypeError('--next は1〜50を指定してください。');
      options.limit = Number(value);
    } else if (arg === '--running') {
      const id = args[++index];
      if (!/^DEV-\d{3,}$/u.test(id ?? '') || options.running?.includes(id)) throw new TypeError('--running のIDが不正または重複しています。');
      (options.running ??= []).push(id);
    } else if (arg === '--verifying') {
      const id = args[++index];
      if (!/^DEV-\d{3,}$/u.test(id ?? '') || options.verifying?.includes(id)) throw new TypeError('--verifying のIDが不正または重複しています。');
      (options.verifying ??= []).push(id);
    } else if (arg === '--item' && options.limit === undefined) {
      const id = args[++index];
      if (!/^DEV-\d{3,}$/u.test(id ?? '') || options.ids?.includes(id)) throw new TypeError('--item のIDが不正または重複しています。');
      (options.ids ??= []).push(id);
    } else throw new TypeError('未対応または重複した進捗引数です。');
  }
  if (options.running && options.limit === undefined && !options.ids) throw new TypeError('--running には --next または --item が必要です。');
  if (options.verifying && options.limit === undefined && !options.ids) throw new TypeError('--verifying には --next または --item が必要です。');
  if (options.brief && options.limit === undefined && !options.ids) throw new TypeError('--brief には --next または --item が必要です。');
  return options;
}

// 長い進捗履歴は末尾を返し、全文を取得できるよう省略の有無を示す。
export function briefPlanItem(item, limit = 400) {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new TypeError('根拠の表示上限が不正です。');
  const characters = Array.from(item.evidence);
  return { ...item, evidence: characters.slice(-limit).join(''), evidence_truncated: characters.length > limit };
}

export function selectPlanWork(plan, { limit, ids, rules, running = [], verifying = [] } = {}) {
  if (limit !== undefined && ids !== undefined) throw new TypeError('進捗の選択方法が競合しています。');
  if (limit !== undefined) {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) throw new TypeError('件数は1〜50を指定してください。');
    return selectAvailableWork(plan.items, rules, limit, { running, verifying });
  }
  if (ids !== undefined) {
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw new TypeError('ID指定が不正です。');
    return ids.map((id) => {
      const item = plan.items.find((entry) => entry.id === id);
      if (!item) throw new TypeError('未知の計画IDです。');
      return item;
    });
  }
  return plan.items;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
  const options = parseProgressArguments(process.argv.slice(2));
  const root = fileURLToPath(new URL('../', import.meta.url));
  const markdown = readFileSync(resolve(root, 'docs/DEVELOPMENT_PLAN.md'), 'utf8');
  const archive = readFileSync(resolve(root, 'docs/DEVELOPMENT_EXECUTION_HISTORY.md'), 'utf8');
  const plan = parsePlanProgress(markdown, archive);
  const rules = parseWorkSelectionRules(markdown, archive);
  const migration = summarizeMigration(JSON.parse(readFileSync(resolve(root, 'tests-node/legacy-test-crosswalk.json'), 'utf8')).cases);
  const measuredAt = new Date().toISOString();
  const unresolved = plan.items.filter((item) => !['完了', '対象外'].includes(item.state));
  const filtered = options.limit !== undefined || options.ids !== undefined;
  const selected = selectPlanWork(plan, { ...options, rules });
  const explanations = (filtered ? selected : []).map(({ id }) => explainWork(plan.items, rules, id, { running: options.running, verifying: options.verifying }));
  const displayed = options.brief ? selected.map((item) => briefPlanItem(item)) : selected;
  const { items: _items, ...planTotals } = plan;
  const report = options.json
    ? JSON.stringify({ measuredAt, validationScope: ['Windows'], plan: filtered ? planTotals : { ...plan, items: unresolved }, migration,
      ...(filtered ? { selected: displayed, explanations } : {}) }, null, 2)
    : [
      '算定時点（UTC）: ' + measuredAt,
      formatProgress(plan, migration),
      ...(filtered ? displayed : unresolved).map((item) => {
        const explanation = explanations.find((entry) => entry.id === item.id);
        const risks = explanation?.integrationRisks.map(({ with: other, resources }) => other + ' ' + resources.join('、')).join(' / ');
        const conflicts = explanation?.verificationConflicts.map(({ with: other, resources }) => other + ' ' + resources.join('、')).join(' / ');
        const riskText = (risks ? ' — 統合時に照合 ' + risks : '') + (conflicts ? ' — 検証待ち ' + conflicts : '');
        if (options.limit !== undefined) return item.id + ' ' + item.title + ' — 優先度 '
          + explanation.priority + ' — 着手可能 — ' + explanation.remaining + riskText;
        return item.id + ' ' + item.state + ' — '
          + (explanation ? (explanation.reasons.join('、') || '着手可能') + ' — '
            + (risks ? '統合時に照合 ' + risks + ' — ' : '')
            + (conflicts ? '検証待ち ' + conflicts + ' — ' : '')
            + (explanation.verificationPending.length ? '全体検証待ち ' + explanation.verificationPending.join('、') + ' — ' : '')
            + (explanation.resume ? '再開条件 ' + explanation.resume + ' — ' : '') : '')
          + (item.evidence_truncated ? '［先行する根拠を省略］' : '') + item.evidence;
      }),
    ].join('\n');
  process.stdout.write(report + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 2;
  }
}
