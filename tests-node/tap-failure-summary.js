import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tapResultPattern = /^\s*(not ok) (\d+) - (.+)$/u;
const tapLocationPattern = /^\s+location:\s*['"]?(.+?)['"]?\s*$/u;

// 各バッチの最終集計が揃い、件数が整合するときだけ合計する。
export function summarizeTapTotals(output, expectedBatches) {
  if (typeof output !== 'string' || !Number.isSafeInteger(expectedBatches) || expectedBatches < 0) return null;
  const groups = [];
  let current;
  for (const line of output.split(/\r?\n/u)) {
    const match = line.match(/^# (tests|pass|fail|skipped|todo) (\d+)$/u);
    if (!match) continue;
    const [, key, raw] = match;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) return null;
    if (key === 'tests') { current = {}; groups.push(current); }
    if (!current || Object.hasOwn(current, key)) return null;
    current[key] = value;
  }
  if (groups.length !== expectedBatches) return null;
  const totals = { tests: 0, pass: 0, fail: 0, skipped: 0 };
  for (const group of groups) {
    if (Object.keys(totals).some((key) => !Object.hasOwn(group, key))) return null;
    const accounted = group.pass + group.fail + group.skipped;
    if (!Number.isSafeInteger(accounted) || (group.tests !== accounted && group.tests !== accounted + (group.todo ?? 0))) return null;
    for (const key of Object.keys(totals)) {
      totals[key] += group[key];
      if (!Number.isSafeInteger(totals[key])) return null;
    }
  }
  return totals;
}

// 失敗で後続を起動しなかった場合も、実行済みの失敗件数は診断に残す。
export function summarizeTapExecution(output, { plannedBatches, executedBatches, exitCode } = {}) {
  if (plannedBatches === 0 && executedBatches === 0 && exitCode === 0) return summarizeTapTotals(output, 0);
  if (!Number.isSafeInteger(plannedBatches) || !Number.isSafeInteger(executedBatches)
      || executedBatches < 1 || executedBatches > plannedBatches) return null;
  const totals = summarizeTapTotals(output, executedBatches);
  if (!totals) return null;
  if (executedBatches < plannedBatches && (!Number.isSafeInteger(exitCode) || exitCode <= 0 || totals.fail < 1)) return null;
  return totals;
}

const failureCategories = new Map([
  ['ERR_ASSERTION', 'assertion'], ['ERR_MODULE_NOT_FOUND', 'module-resolution'],
  ['MODULE_NOT_FOUND', 'module-resolution'], ['ERR_PACKAGE_PATH_NOT_EXPORTED', 'module-resolution'],
  ['ERR_TEST_TIMEOUT', 'timeout'], ['ETIMEDOUT', 'timeout'], ['ABORT_ERR', 'cancelled'],
  ['ERR_INVALID_ARG_TYPE', 'invalid-input'], ['ERR_INVALID_ARG_VALUE', 'invalid-input'],
  ['ENOENT', 'filesystem'], ['EACCES', 'permission'], ['EPERM', 'permission'],
  ['ECONNREFUSED', 'connection'], ['ECONNRESET', 'connection'],
]);

function validOrigin(origin) {
  return origin && typeof origin.file === 'string' && /^(?:src|scripts|tests-node)\/[\w./-]+\.(?:js|mjs|cjs)$/u.test(origin.file)
    && !origin.file.split('/').some((part) => !part || part === '.' || part === '..' || part === 'node_modules')
    && Number.isSafeInteger(origin.line) && origin.line > 0;
}

export function findFailureOrigin(error, root = process.cwd()) {
  const chain = [];
  const seen = new Set();
  while (error && typeof error === 'object' && !seen.has(error) && seen.size < 8) {
    seen.add(error);
    chain.push(error);
    error = error.cause;
  }
  for (const item of chain.reverse()) {
    if (typeof item.stack !== 'string') continue;
    for (const frame of item.stack.split(/\r?\n/u)) {
      if (!/^\s*at /u.test(frame)) continue;
      const match = frame.match(/(file:\/\/\/[^)\r\n]+|[A-Za-z]:[\\/][^)\r\n]+|\/[^)\r\n]+):(\d+):(\d+)\)?$/u);
      if (!match) continue;
      try {
        const absolute = match[1].startsWith('file:') ? fileURLToPath(match[1]) : match[1];
        const origin = { file: path.relative(root, absolute).split(path.sep).join('/'), line: Number(match[2]) };
        if (validOrigin(origin)) return origin;
      } catch { /* 解決できないスタック位置は使わない。 */ }
    }
  }
  return null;
}

// 例外本文や未知のコードを含めず、観測できた原因の種類を集約する。
export function summarizeFailureDiagnostics(entries, { maximumGroups = 12 } = {}) {
  if (!Array.isArray(entries) || !Number.isSafeInteger(maximumGroups) || maximumGroups < 1) {
    throw new TypeError('失敗診断の引数が不正です。');
  }
  const groups = new Map();
  let omitted = 0;
  for (const entry of entries) {
    let category = 'unknown';
    let code = null;
    let error = entry?.error;
    const seen = new Set();
    while (error && typeof error === 'object' && !seen.has(error) && seen.size < 8) {
      seen.add(error);
      if (error.failureType === 'testTimeoutFailure') { category = 'timeout'; code = 'testTimeoutFailure'; }
      if (failureCategories.has(error.code)) { category = failureCategories.get(error.code); code = error.code; }
      error = error.cause;
    }
    const file = typeof entry?.file === 'string' && /^tests-node\/[\w./-]+$/u.test(entry.file)
      && !entry.file.split('/').some((part) => !part || part === '.' || part === '..') ? entry.file : null;
    const line = Number.isSafeInteger(entry?.line) && entry.line > 0 ? entry.line : null;
    const origin = findFailureOrigin(entry?.error);
    const key = file && line ? JSON.stringify([file, line, category, code, origin]) : Symbol();
    const existing = groups.get(key);
    if (existing) existing.count++;
    else if (groups.size < maximumGroups) groups.set(key, { category, code, file, line, count: 1, ...(origin ? { origin } : {}) });
    else omitted++;
  }
  return { count: entries.length, groups: [...groups.values()], omitted };
}

export function combineFailureDiagnostics(reports, { maximumGroups = 12 } = {}) {
  if (!Array.isArray(reports) || !Number.isSafeInteger(maximumGroups) || maximumGroups < 1) {
    throw new TypeError('失敗診断の集約引数が不正です。');
  }
  const groups = new Map();
  let count = 0;
  let omitted = 0;
  for (const report of reports) {
    if (!report || !Number.isSafeInteger(report.count) || report.count < 0 || !Number.isSafeInteger(report.omitted)
        || report.omitted < 0 || !Array.isArray(report.groups)) throw new TypeError('失敗診断の形式が不正です。');
    let accounted = report.omitted;
    for (const group of report.groups) {
      const category = group?.code === 'testTimeoutFailure' ? 'timeout' : failureCategories.get(group?.code) ?? 'unknown';
      const file = typeof group?.file === 'string' && /^tests-node\/[\w./-]+$/u.test(group.file)
        && !group.file.split('/').some((part) => !part || part === '.' || part === '..') ? group.file : null;
      if (!Number.isSafeInteger(group?.count) || group.count < 1 || group.category !== category
          || (group.code !== null && category === 'unknown')
          || (group.line !== null && (!Number.isSafeInteger(group.line) || group.line < 1))
          || (group.file !== null && !file) || (group.origin !== undefined && !validOrigin(group.origin))) {
        throw new TypeError('失敗診断の項目が不正です。');
      }
      accounted += group.count;
      const key = file && group.line ? JSON.stringify([file, group.line, category, group.code, group.origin ?? null]) : Symbol();
      const previous = groups.get(key);
      if (previous) previous.count += group.count;
      else if (groups.size < maximumGroups) groups.set(key, { category, code: group.code, file, line: group.line,
        count: group.count, ...(group.origin ? { origin: { file: group.origin.file, line: group.origin.line } } : {}) });
      else omitted += group.count;
    }
    if (accounted !== report.count) throw new TypeError('失敗診断の件数が一致しません。');
    count += report.count;
    omitted += report.omitted;
  }
  return { count, groups: [...groups.values()], omitted };
}

export function summarizeTapFailures(output, { maximumFailures = 8, maximumNameLength = 180 } = {}) {
  if (typeof output !== 'string' || !Number.isSafeInteger(maximumFailures) || maximumFailures < 1
      || !Number.isSafeInteger(maximumNameLength) || maximumNameLength < 24) {
    throw new TypeError('TAP failure summary requires text and positive bounded output limits.');
  }
  const lines = output.split(/\r?\n/u);
  const failures = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = tapResultPattern.exec(lines[index]);
    if (!match) continue;
    let location = '';
    for (let detail = index + 1; detail < lines.length; detail += 1) {
      if (/^\s*(?:ok|not ok) \d+\b/u.test(lines[detail])) break;
      const found = tapLocationPattern.exec(lines[detail]);
      if (found) { location = found[1]; break; }
    }
    failures.push({ number: Number(match[2]), name: match[3], location });
  }
  const isFile = (failure) => /\.test\.(?:js|cjs|mjs)$/iu.test(failure.name);
  const normalizePath = (value) => value.replaceAll('\\', '/').replace(/\/+/gu, '/').replace(/:\d+(?::\d+)?$/u, '');
  const cases = failures.filter((failure) => !isFile(failure));
  // 同じファイルの子ケースがある場合だけ、重複するファイル失敗を省く。
  const selected = failures.filter((failure) => {
    if (!isFile(failure)) return true;
    const file = normalizePath(failure.name);
    return !cases.some((entry) => {
      if (!entry.location) return false;
      const location = normalizePath(entry.location);
      return location === file || location.endsWith('/' + file);
    });
  });
  const unique = [...new Map(selected.map((failure) => [`${failure.name}\n${failure.location}`, failure])).values()];
  const linesOut = unique.slice(0, maximumFailures).map(({ number, name, location }) => {
    const label = name.length > maximumNameLength ? `${name.slice(0, maximumNameLength - 1)}…` : name;
    return `- not ok ${number} - ${label}${location ? ` (${location})` : ''}`;
  });
  if (!unique.length) return { count: 0, lines: [] };
  if (unique.length > linesOut.length) linesOut.push(`- … ${unique.length - linesOut.length} more failure(s)`);
  return { count: unique.length, lines: linesOut };
}
