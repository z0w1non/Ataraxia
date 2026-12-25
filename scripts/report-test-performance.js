import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessPerformanceHistory, buildPerformanceReport } from '../tests-node/test-infrastructure/test-performance-observation.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
let baseline;
let current = path.join(root, 'runtime', 'test-performance');
let json = false;
let check = false;
for (let index = 0; index < args.length; index++) {
  const arg = args[index];
  if (arg === '--json') json = true;
  else if (arg === '--check') check = true;
  else if (['--baseline', '--current'].includes(arg) && args[index + 1] && !args[index + 1].startsWith('--')) {
    const directory = path.resolve(args[++index]);
    if (arg === '--baseline') baseline = directory;
    else current = directory;
  } else throw new TypeError('引数は --baseline <ディレクトリ> --current <ディレクトリ> --json --check です。');
}

async function readRecords(directory) {
  let entries;
  try {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new TypeError('記録先が通常のディレクトリではありません。');
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) { if (error.code === 'ENOENT') return { records: [], invalid: 0 }; throw error; }
  const records = [];
  let invalid = 0;
  for (const entry of entries) {
    if (!/^run-[0-9a-f-]{36}\.json$/u.test(entry.name) || !entry.isFile() || entry.isSymbolicLink()) continue;
    const target = path.join(directory, entry.name);
    try {
      const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1) { invalid++; continue; }
      const record = JSON.parse(await readFile(target, 'utf8'));
      if (record.owner !== 'ataraxia-test-performance-v1' || entry.name !== 'run-' + record.id + '.json'
          || record.schema_version !== 1 || !Number.isFinite(Date.parse(record.recorded_at))) { invalid++; continue; }
      records.push(record);
    } catch { invalid++; }
  }
  records.sort((a, b) => a.recorded_at.localeCompare(b.recorded_at) || a.id.localeCompare(b.id));
  return { records, invalid };
}

const recent = await readRecords(current);
const report = { ...buildPerformanceReport(recent.records), invalid_records: recent.invalid };
if (baseline) {
  const before = await readRecords(baseline);
  report.baseline_invalid_records = before.invalid;
  report.baseline_comparisons = report.groups.map(({ context }) => {
    const same = (entry) => JSON.stringify(Object.entries(entry.context).sort()) === JSON.stringify(Object.entries(context).sort());
    return { context, ...assessPerformanceHistory(before.records.filter(same), recent.records.filter(same).slice(-5)) };
  });
}
if (json) process.stdout.write(JSON.stringify(report, null, 2) + '\n');
else {
  for (const group of report.groups) {
    process.stdout.write(group.context.suite + ' ' + group.context.mode + ' / ' + JSON.stringify(group.statuses)
      + ' / 時間ms ' + JSON.stringify(group.duration_ms) + '\n');
    process.stdout.write('  遅い対象 ' + JSON.stringify(group.slow_files.slice(0, 5)) + '\n');
    process.stdout.write('  実行結果・資源 ' + JSON.stringify(group.outcomes) + '\n');
    if (group.latest_slow_cases.length) process.stdout.write('  直近の遅いケース '
      + JSON.stringify(group.latest_slow_cases.slice(0, 5)) + '\n');
    const comparison = report.baseline_comparisons?.find((entry) => entry.context === group.context) ?? group.comparison;
    process.stdout.write('  比較 ' + JSON.stringify(comparison) + '\n');
  }
  if (!report.groups.length) process.stdout.write('比較可能な記録がありません。\n');
  if (report.invalid_records || report.baseline_invalid_records) process.stdout.write('破損記録を検出しました。\n');
}
if (check) {
  const comparisons = report.baseline_comparisons ?? report.groups.map((group) => group.comparison);
  process.exitCode = report.invalid_records || report.baseline_invalid_records || !comparisons.length
    || comparisons.some((entry) => entry.status === '保留') ? 2 : comparisons.some((entry) => entry.status === '増加候補') ? 1 : 0;
}
