import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
