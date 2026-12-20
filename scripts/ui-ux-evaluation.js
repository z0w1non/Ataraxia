import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// 操作本文や参加者情報を受け取らず、匿名の試行件数と負荷だけを集計する。
export function summarizeUiTaskEvaluations(records) {
  if (!Array.isArray(records)) throw new TypeError('評価記録の配列が必要です。');
  const fields = new Set(['task', 'outcome', 'elapsedMs', 'actions', 'transitions']);
  const groups = new Map();
  for (const record of records) {
    if (!record || Object.keys(record).some((key) => !fields.has(key))
        || !/^UIOP-\d{3}$/u.test(record.task ?? '') || !['completed', 'failed', 'abandoned'].includes(record.outcome)
        || !['elapsedMs', 'actions', 'transitions'].every((key) => Number.isSafeInteger(record[key]) && record[key] >= 0)) {
      throw new TypeError('評価記録の形式が不正です。');
    }
    const group = groups.get(record.task) ?? [];
    group.push(record);
    groups.set(record.task, group);
  }
  const median = (values) => {
    if (!values.length) return null;
    const sorted = [...values].sort((a, b) => a - b);
    return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
  };
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([task, group]) => {
    const completed = group.filter((record) => record.outcome === 'completed');
    return { task, attempts: group.length, completed: completed.length, completionRate: completed.length / group.length,
      medianCompletedMs: median(completed.map((record) => record.elapsedMs)),
      medianActions: median(group.map((record) => record.actions)),
      medianTransitions: median(group.map((record) => record.transitions)) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 3) throw new TypeError('匿名評価JSONのパスを指定してください。');
  console.log(JSON.stringify(summarizeUiTaskEvaluations(JSON.parse(await readFile(process.argv[2], 'utf8'))), null, 2));
}
