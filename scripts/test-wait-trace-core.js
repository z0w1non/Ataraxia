import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 実プロセスを使う診断は既存の専用スモークに限定する。
export function isWaitTraceSmoke(file) {
  return ['tests-node/run-session-execution-lock-smoke.js', 'tests-node/run-command-runner-smoke.js',
    'tests-node/run-koboldcpp-process-smoke.js', 'tests-node/run-electron-gui-smoke.js'].includes(file);
}

// 観測と静的判定は独立した証拠として数える。観測だけで用途を判定しない。
export function summarizeReviewedWaitTrace(summary, reviews, reviewed) {
  const observed = new Set(summary.observedKeys);
  const reviewedAndObserved = new Set(reviews.flatMap((review) => review.entries)
    .map(({ file, line }) => file + ':' + line).filter((key) => observed.has(key))).size;
  return { staticallyReviewed: reviewed.staticallyReviewed, reviewedAndObserved,
    dynamicEvidenceMissing: summary.unobservedLocations, stale: reviewed.stale,
    reviewRequired: reviewed.stale.length > 0 || reviewedAndObserved < summary.locations };
}

// 実行が成功し候補集合が一致する記録だけを採用する。位置の観測は待機の妥当性を保証しない。
export function summarizeWaitTraceReports(population, fingerprint, input) {
  const reports = Array.isArray(input) ? input : [input];
  if (!reports.length || reports.length > 1000) throw new TypeError('待機記録数が不正です。');
  const sites = new Set(population.map(({ file, line }) => file + ':' + line));
  const observed = new Set(), entered = new Set(), conditions = new Set(), files = new Set();
  const indirect = new Set(population.filter(({ file, type }) => file.startsWith('tests-node/') && type === 'indirect')
    .map(({ file, line }) => file + ':' + line));
  const loops = new Set(population.filter(({ file, type, loop }) => file.startsWith('tests-node/') && type === 'direct' && loop)
    .map(({ file, line }) => file + ':' + line));
  const count = (value) => Number.isSafeInteger(value) && value >= 0;
  const duration = (value) => Number.isFinite(value) && value >= 0;
  for (const report of reports) {
    if (!report || typeof report.file !== 'string'
      || !/^tests-node\/[\w./-]+\.test\.js$/u.test(report.file) && !isWaitTraceSmoke(report.file)
      || report.file.includes('..') || files.has(report.file) || report.populationSha256 !== fingerprint
      || report.stable !== true || report.exitCode !== 0 || report.timedOut !== false || report.dropped !== 0
      || !count(report.processes) || report.processes < 1 || !count(report.contexts) || report.contexts < 1
      || !Array.isArray(report.observed)) throw new TypeError('待機記録が無効または古い状態です。');
    files.add(report.file);
    const local = new Set();
    for (const entry of report.observed) {
      if (!entry || !sites.has(entry.key) || local.has(entry.key)
        || !['fired', 'cancelled', 'pending'].every((key) => count(entry[key]))
        || !duration(entry.totalDelayMs) || !duration(entry.maxDelayMs)
        || entry.fired + entry.cancelled + entry.pending === 0) throw new TypeError('待機位置の記録が不正です。');
      local.add(entry.key);
      observed.add(entry.key);
    }
    if (report.unobservedLocations !== sites.size - local.size) throw new TypeError('未観測位置の件数が一致しません。');
    if (report.entered !== undefined) {
      if (!Array.isArray(report.entered) || new Set(report.entered).size !== report.entered.length
          || report.entered.some((key) => !indirect.has(key))) throw new TypeError('待機呼出しの記録が不正です。');
      for (const key of report.entered) entered.add(key);
    }
    if (report.conditions !== undefined) {
      if (!Array.isArray(report.conditions) || new Set(report.conditions).size !== report.conditions.length
          || report.conditions.some((key) => !loops.has(key))) throw new TypeError('待機条件の記録が不正です。');
      for (const key of report.conditions) conditions.add(key);
    }
  }
  const timerObservedKeys = [...observed].sort();
  for (const key of entered) observed.add(key);
  for (const key of conditions) observed.add(key);
  return { populationSha256: fingerprint, reports: reports.length, locations: sites.size,
    observedLocations: observed.size, unobservedLocations: sites.size - observed.size,
    observedKeys: [...observed].sort(), timerObservedKeys, enteredKeys: [...entered].sort(), conditionKeys: [...conditions].sort(),
    scope: 'Nodeタイマー生成、待機呼出し式への到達、関連ループ条件の評価。条件評価と到達は成功を意味せず、時間の位置間加算は不可。' };
}

// スタック本文は保存せず、棚卸しに存在する相対位置だけを採用する。
export function findWaitTraceSites(stack, root, sites) {
  const found = new Set();
  for (const line of String(stack ?? '').split('\n')) {
    const match = line.match(/(?:\(|\s)((?:file:\/\/\/|[A-Za-z]:[\\/]|\/).+):(\d+):(\d+)\)?$/u);
    if (!match) continue;
    let absolute;
    try { absolute = match[1].startsWith('file:') ? fileURLToPath(match[1]) : match[1]; }
    catch { continue; }
    const relative = path.relative(root, absolute).split(path.sep).join('/');
    if (!relative || relative.startsWith('../') || path.isAbsolute(relative)) continue;
    const key = relative + ':' + match[2];
    if (sites.has(key)) found.add(key);
  }
  return [...found];
}

// 一つのタイマーが複数の呼出し位置に現れる場合は各位置へ記録する。
export function createWaitTraceAccumulator({ maxActive = 100000 } = {}) {
  const active = new Map(), totals = new Map();
  let dropped = 0;
  const row = (key) => {
    if (!totals.has(key)) totals.set(key, { fired: 0, cancelled: 0, pending: 0, totalDelayMs: 0, maxDelayMs: 0 });
    return totals.get(key);
  };
  return {
    start(id, keys, now) {
      if (!keys.length) return;
      if (active.size >= maxActive) { dropped++; return; }
      active.set(id, { keys: [...new Set(keys)], started: now, fired: false });
    },
    fire(id, now) {
      const timer = active.get(id);
      if (!timer || timer.fired) return;
      timer.fired = true;
      const elapsed = Math.max(0, now - timer.started);
      for (const key of timer.keys) {
        const entry = row(key);
        entry.fired++;
        entry.totalDelayMs += elapsed;
        entry.maxDelayMs = Math.max(entry.maxDelayMs, elapsed);
      }
    },
    destroy(id) {
      const timer = active.get(id);
      if (!timer) return;
      if (!timer.fired) for (const key of timer.keys) row(key).cancelled++;
      active.delete(id);
    },
    snapshot() {
      const result = new Map([...totals].map(([key, value]) => [key, { ...value }]));
      for (const timer of active.values()) if (!timer.fired) for (const key of timer.keys) {
        if (!result.has(key)) result.set(key, { fired: 0, cancelled: 0, pending: 0, totalDelayMs: 0, maxDelayMs: 0 });
        result.get(key).pending++;
      }
      return { dropped, sites: [...result].sort(([a], [b]) => a.localeCompare(b, 'en'))
        .map(([key, value]) => ({ key, ...value })) };
    },
  };
}
