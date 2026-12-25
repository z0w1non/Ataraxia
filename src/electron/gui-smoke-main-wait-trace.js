import path from 'node:path';
import { fileURLToPath } from 'node:url';

const candidatePattern = /^src\/electron\/[\w-]+\.js:([1-9]\d*)$/u;

// スタック本文から候補集合にある相対位置だけを取り出す。
export function findMainGuiWaitKeys(stack, root, allowedKeys) {
  const found = new Set();
  if (typeof stack !== 'string') return [];
  for (const frame of stack.split('\n')) {
    if (/^\s*at async\b/u.test(frame)) continue;
    const match = frame.match(/(?:\(|\s)((?:file:\/\/\/|[A-Za-z]:[\\/]|\/).+):(\d+):(\d+)\)?$/u);
    if (!match) continue;
    let absolute;
    try { absolute = match[1].startsWith('file:') ? fileURLToPath(match[1]) : match[1]; }
    catch { continue; }
    const relative = path.relative(root, absolute).split(path.sep).join('/');
    if (!relative || relative.startsWith('../') || path.isAbsolute(relative)) continue;
    const key = relative + ':' + match[2];
    if (allowedKeys.has(key)) found.add(key);
  }
  return [...found];
}

// 明示的な GUI 診断時だけタイマー生成を観測する。失敗はタイマー動作に伝播させない。
export function installMainGuiWaitTrace({ enabled = false, root, allowedKeys, emit,
  maxCaptures = 100000, maxKeys = 5000 } = {}) {
  if (!enabled) return null;
  if (typeof root !== 'string' || !path.isAbsolute(root) || typeof emit !== 'function'
      || !(Array.isArray(allowedKeys) || allowedKeys instanceof Set)
      || (Array.isArray(allowedKeys) ? allowedKeys.length : allowedKeys.size) > 5000
      || !Number.isSafeInteger(maxCaptures) || maxCaptures < 1 || maxCaptures > 1000000
      || !Number.isSafeInteger(maxKeys) || maxKeys < 1 || maxKeys > 5000) {
    throw new TypeError('GUIメイン待機診断の設定が不正です。');
  }
  const allowed = new Set(allowedKeys);
  if (allowed.size > 5000 || [...allowed].some((key) => typeof key !== 'string'
      || !candidatePattern.test(key) || !Number.isSafeInteger(Number(key.split(':').at(-1))))) {
    throw new TypeError('GUIメイン待機診断の候補が不正です。');
  }
  const originals = { setTimeout: globalThis.setTimeout, setInterval: globalThis.setInterval };
  const observed = new Set();
  let captures = 0, dropped = false, notifying = false, disposed = false;
  const notify = (keys, lost) => {
    if (notifying) return;
    notifying = true;
    try { emit('GUI_WAIT_TRACE_HIT:' + JSON.stringify({ keys, dropped: lost || dropped })); }
    catch { dropped = true; }
    finally { notifying = false; }
  };
  const markDropped = () => {
    if (!dropped) { dropped = true; notify([], true); }
  };
  const wrap = (original) => function tracedTimer(...args) {
    if (!disposed && !notifying) {
      try {
        if (captures >= maxCaptures) markDropped();
        else {
          captures++;
          const holder = {};
          Error.captureStackTrace(holder, tracedTimer);
          const keys = [];
          for (const key of findMainGuiWaitKeys(holder.stack, root, allowed)) {
            if (observed.has(key)) continue;
            if (observed.size >= maxKeys) { markDropped(); continue; }
            observed.add(key);
            keys.push(key);
          }
          if (keys.length) notify(keys, false);
        }
      } catch { markDropped(); }
    }
    return Reflect.apply(original, this, args);
  };
  const wrappers = { setTimeout: wrap(originals.setTimeout), setInterval: wrap(originals.setInterval) };
  globalThis.setTimeout = wrappers.setTimeout;
  globalThis.setInterval = wrappers.setInterval;
  return {
    snapshot() { return { keys: [...observed].sort(), dropped, captures }; },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const name of Object.keys(originals)) {
        if (globalThis[name] === wrappers[name]) globalThis[name] = originals[name];
      }
    },
  };
}
