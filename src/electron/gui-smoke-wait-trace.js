import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isOwnedCompactSmokeTemporaryRoot } from '../platform/gui-smoke-directory.js';
import { installMainGuiWaitTrace } from './gui-smoke-main-wait-trace.js';

// 実行用コードと原文の前後行が一意に一致する位置だけを対応付ける。
export function mapGuiWaitSource(source, sites) {
  const lines = source.split(/\r?\n/u).map((line) => line.trim());
  const byLine = new Map();
  for (const site of sites) {
    const group = byLine.get(site.context[3]) ?? [];
    group.push(site);
    byLine.set(site.context[3], group);
  }
  const result = {};
  for (let i = 0; i < lines.length; i++) {
    const candidates = byLine.get(lines[i]);
    if (!candidates || !lines[i]) continue;
    const scores = candidates.map((site) => {
      let score = 0;
      const matchedSides = new Set();
      for (const direction of [-1, 1]) {
        for (let distance = 1; distance <= 3; distance++) {
          const expected = site.context[3 + direction * distance];
          if (expected !== lines[i + direction * distance]) break;
          // 括弧や空行だけの一致は識別根拠にしない。
          if (/[\p{L}\p{N}_$]{4}/u.test(expected)) { score++; matchedSides.add(direction); }
        }
      }
      return { key: site.key, score: matchedSides.size === 2 || score >= 3 ? score : 0 };
    }).sort((a, b) => b.score - a.score);
    if (scores[0].score >= 2 && (!scores[1] || scores[0].score > scores[1].score)) result[i + 1] = scores[0].key;
  }
  // 明示的に計測した while の条件行を、厳密に対応した待機行へ結び付ける。
  const byKey = new Map(sites.map((site) => [site.key, site]));
  const aliases = new Map();
  for (const [line, key] of Object.entries(result)) {
    const index = Number(line) - 1;
    const site = byKey.get(key);
    for (let distance = 1; distance <= 3; distance++) {
      const header = lines[index - distance];
      if (!header?.startsWith('while ((globalThis.__ataraxiaGuiWaitTrace?.condition ?? Boolean)(')
          || header !== site.context[3 - distance]) continue;
      const target = index - distance + 1;
      const keys = aliases.get(target) ?? new Set();
      keys.add(key);
      aliases.set(target, keys);
    }
  }
  for (const [line, keys] of aliases) {
    if (keys.size === 1 && (!result[line] || keys.has(result[line]))) result[line] = [...keys][0];
  }
  return result;
}

// 計測時だけ、構文木で特定した条件を一度評価する形に置換する。行数は変えない。
export function instrumentGuiWaitLoops(source, sites, mapping = mapGuiWaitSource(source, sites)) {
  const lines = source.split('\n');
  const byKey = new Map(sites.map((site) => [site.key, site]));
  const occurrences = new Map(), proposals = new Map();
  for (const [line, key] of Object.entries(mapping)) {
    const list = occurrences.get(key) ?? [];
    list.push(Number(line));
    occurrences.set(key, list);
  }
  for (const [key, positions] of occurrences) {
    const loop = byKey.get(key)?.loop;
    if (!loop || positions.length !== 1 || !Number.isSafeInteger(loop.offset) || loop.offset > 0 || loop.offset < -1000
        || typeof loop.header !== 'string' || loop.header.length > 10000 || /[\r\n]/u.test(loop.header)
        || loop.header.includes('__ataraxiaGuiWaitTrace') || loop.header.includes('$' + '{')
        || !Number.isSafeInteger(loop.start) || !Number.isSafeInteger(loop.end)
        || loop.start < 1 || loop.end <= loop.start || loop.end >= loop.header.length
        || !/^while\s*\(\s*$/u.test(loop.header.slice(0, loop.start))
        || !/^\s*\)/u.test(loop.header.slice(loop.end))) continue;
    const line = positions[0] + loop.offset;
    if (line < 1 || lines[line - 1]?.trim() !== loop.header || mapping[line] && mapping[line] !== key) continue;
    const group = proposals.get(line) ?? [];
    group.push({ key, loop });
    proposals.set(line, group);
  }
  const mapped = { ...mapping };
  for (const [line, group] of proposals) {
    if (group.length !== 1) continue;
    const { key, loop } = group[0], raw = lines[line - 1];
    const indent = raw.indexOf(loop.header);
    if (indent < 0) continue;
    const start = indent + loop.start, end = indent + loop.end;
    lines[line - 1] = raw.slice(0, start) + 'globalThis.__ataraxiaGuiWaitTrace.condition(('
      + raw.slice(start, end) + '))' + raw.slice(end);
    mapped[line] = key;
  }
  return { source: lines.join('\n'), mapping: mapped };
}

// 同期スタックの最も近い対応位置だけを待機結果の呼出し元とする。
export function mapGuiWaitOutcome(frames, maps, forwardedFrom = new Map()) {
  if (!Array.isArray(frames)) throw new TypeError('GUI待機診断の位置が不正です。');
  for (const frame of frames) {
    if (typeof frame !== 'string' || !/^\d+:\d+$/u.test(frame)) throw new Error('GUI待機診断の位置が不正です。');
  }
  let key, owner;
  for (const frame of frames) {
    const [script, line] = frame.split(':');
    const candidate = maps.get(Number(script))?.[line];
    if (!candidate) continue;
    if (!key) { key = candidate; owner = script; continue; }
    // 同じ実行コードの局所委譲だけをたどり、無関係な祖先には帰属させない。
    if (script !== owner || !forwardedFrom.get(key)?.has(candidate)) break;
    key = candidate;
  }
  return key;
}

// レンダラーではタイマー生成時の呼出し位置だけを保持する。
export function installRendererGuiWaitTrace() {
  if (globalThis.__ataraxiaGuiWaitTrace) throw new Error('GUI待機診断が既に有効です。');
  const timeout = globalThis.setTimeout, interval = globalThis.setInterval;
  const previousLimit = Error.stackTraceLimit;
  Error.stackTraceLimit = 40;
  const frames = new Set();
  const outcomes = new Map();
  let dropped = false;
  const capture = () => {
    const result = [];
    const stack = new Error().stack ?? '';
    for (const line of stack.split('\n')) {
      // 非同期の祖先はタイマー生成時の同期呼出しを証明しない。
      if (/^\s*at async\b/u.test(line)) continue;
      for (const match of line.matchAll(/ataraxia-gui-wait-(\d+)\.js:(\d+):\d+/gu)) {
        const key = match[1] + ':' + match[2];
        if (!result.includes(key)) result.push(key);
      }
    }
    return result;
  };
  const wrap = (original) => function (...args) {
    for (const key of capture()) {
      if (frames.size < 20000 || frames.has(key)) frames.add(key);
      else dropped = true;
    }
    return Reflect.apply(original, this, args);
  };
  globalThis.setTimeout = wrap(timeout);
  globalThis.setInterval = wrap(interval);
  Object.defineProperty(globalThis, '__ataraxiaGuiWaitTrace', { configurable: true, value: {
    condition(value) {
      const caller = capture();
      if (caller.length) {
        const phase = value ? 'condition-true' : 'condition-false';
        const key = caller.join(',') + '|' + phase;
        if (outcomes.size < 20000 || outcomes.has(key)) outcomes.set(key, { frames: caller, phase });
        else dropped = true;
      }
      return value;
    },
    begin() {
      const caller = capture();
      if (!caller.length) return undefined;
      const location = caller.join(',');
      return (phase) => {
        const key = location + '|' + phase;
        if (outcomes.size < 20000 || outcomes.has(key)) outcomes.set(key, { frames: caller, phase });
        else dropped = true;
      };
    },
    take() {
      const result = { frames: [...frames], outcomes: [...outcomes.values()], dropped };
      frames.clear(); outcomes.clear(); dropped = false;
      return result;
    },
    dispose() { globalThis.setTimeout = timeout; globalThis.setInterval = interval;
      Error.stackTraceLimit = previousLimit; delete globalThis.__ataraxiaGuiWaitTrace; },
  } });
  return true;
}

// 所有確認済みのGUIスモークでのみ実行コードを計測する。
export function installGuiWaitTrace(webContents, manifestPath, ownerId, temporaryRoot, emit = console.log) {
  const directory = path.dirname(manifestPath);
  const marker = path.join(directory, '.ataraxia-test-owner');
  const validDirectoryName = ['g-' + ownerId, 'ataraxia-electron-smoke-' + ownerId].includes(path.basename(directory))
    || path.basename(directory) === 'g' && isOwnedCompactSmokeTemporaryRoot(temporaryRoot);
  if (!/^[0-9a-f]{32}$/u.test(ownerId ?? '') || path.basename(manifestPath) !== 'gui-wait-manifest.json'
      || path.dirname(directory) !== temporaryRoot || !validDirectoryName
      || realpathSync(directory) !== directory || !lstatSync(directory).isDirectory() || lstatSync(directory).isSymbolicLink()
      || !lstatSync(marker).isFile() || lstatSync(marker).isSymbolicLink() || lstatSync(marker).nlink !== 1
      || readFileSync(marker, 'utf8') !== ownerId || realpathSync(manifestPath) !== manifestPath
      || !lstatSync(manifestPath).isFile() || lstatSync(manifestPath).isSymbolicLink()
      || lstatSync(manifestPath).nlink !== 1 || lstatSync(manifestPath).size > 16 * 1024 * 1024) {
    throw new Error('GUI待機診断の所有領域が不正です。');
  }
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!Array.isArray(manifest.sites) || !manifest.sites.length || manifest.sites.length > 5000
      || new Set(manifest.sites.map((site) => site?.key)).size !== manifest.sites.length || manifest.sites.some((site) =>
    !site || !/^src\/electron\/[\w-]+\.js:\d+$/u.test(site.key) || !Array.isArray(site.context)
    || site.context.length !== 7 || site.context.some((line) => typeof line !== 'string' || line.length > 10000))) {
    throw new TypeError('GUI待機診断の候補が不正です。');
  }
  const siteKeys = new Set(manifest.sites.map(({ key }) => key));
  const forwardedFrom = new Map();
  for (const { key, forwardedFrom: callers } of manifest.sites) {
    if (callers === undefined) continue;
    const file = key.slice(0, key.lastIndexOf(':'));
    if (!/^src\/electron\/gui-smoke-[\w-]+\.js$/u.test(file) || !Array.isArray(callers)
        || !callers.length || callers.length > siteKeys.size || new Set(callers).size !== callers.length
        || callers.some((caller) => typeof caller !== 'string' || caller === key || !siteKeys.has(caller)
          || caller.slice(0, caller.lastIndexOf(':')) !== file)) {
      throw new TypeError('GUI待機の委譲位置が不正です。');
    }
    forwardedFrom.set(key, new Set(callers));
  }
  const method = webContents.executeJavaScript;
  const mainTrace = installMainGuiWaitTrace({ enabled: true, root: fileURLToPath(new URL('../../', import.meta.url)),
    allowedKeys: manifest.sites.map(({ key }) => key), emit });
  const original = method.bind(webContents);
  const maps = new Map(), observed = new Set();
  let sequence = 0, ready;
  const wrapped = async (source, ...args) => {
    ready ??= original('(' + installRendererGuiWaitTrace.toString() + ')()');
    await ready;
    if (typeof source !== 'string' || sequence >= 10000) throw new Error('GUI待機診断の実行上限または引数が不正です。');
    const id = ++sequence;
    const instrumented = instrumentGuiWaitLoops(source, manifest.sites);
    maps.set(id, instrumented.mapping);
    let executionFailed = false;
    try { return await original(instrumented.source + '\n//# sourceURL=ataraxia-gui-wait-' + id + '.js', ...args); }
    catch (error) { executionFailed = true; throw error; }
    finally {
      try {
        const trace = await original('globalThis.__ataraxiaGuiWaitTrace.take()');
        if (!trace || !Array.isArray(trace.frames) || !Array.isArray(trace.outcomes) || typeof trace.dropped !== 'boolean') {
          throw new Error('GUI待機診断の応答が不正です。');
        }
        const fresh = [];
        for (const frame of trace.frames) {
          const [script, line] = frame.split(':');
          const key = maps.get(Number(script))?.[line];
          if (key && !observed.has(key)) { observed.add(key); fresh.push(key); }
        }
        const outcomes = [];
        const outcomeKeys = new Set();
        const phases = new Set(['initial-match', 'initial-miss', 'reevaluated-match', 'reevaluated-miss', 'timeout', 'error', 'aborted',
          'condition-true', 'condition-false']);
        for (const outcome of trace.outcomes) {
          if (!Array.isArray(outcome?.frames) || !phases.has(outcome.phase)) throw new Error('GUI待機診断の結果が不正です。');
          const key = mapGuiWaitOutcome(outcome.frames, maps, forwardedFrom);
          const identity = key + '|' + outcome.phase;
          if (key && !outcomeKeys.has(identity)) {
            outcomeKeys.add(identity);
            outcomes.push({ key, phase: outcome.phase });
          }
        }
        if (fresh.length || outcomes.length || trace.dropped) {
          emit('GUI_WAIT_TRACE_HIT:' + JSON.stringify({ keys: fresh, outcomes, dropped: trace.dropped }));
        }
      } catch (error) {
        if (!executionFailed) throw error;
        emit('GUI_WAIT_TRACE_HIT:' + JSON.stringify({ keys: [], dropped: true }));
      }
    }
  };
  webContents.executeJavaScript = wrapped;
  return () => {
    mainTrace?.dispose();
    if (webContents.executeJavaScript === wrapped) webContents.executeJavaScript = method;
    if (ready) void ready.then(() => original('globalThis.__ataraxiaGuiWaitTrace?.dispose()')).catch(() => {});
    maps.clear();
  };
}
