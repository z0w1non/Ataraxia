import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { collectWaitPopulation, summarizeWaitPopulation } from './audit-test-waits.js';
import { summarizeReviewedWaitTrace } from './test-wait-trace-core.js';
import { describeGuiWaitCallContexts, describeDirectWaitContexts, describeEmbeddedDirectWaitContexts } from './test-wait-contexts.js';

const outcomePhases = new Set(['initial-match', 'initial-miss', 'reevaluated-match', 'reevaluated-miss',
  'timeout', 'error', 'aborted', 'condition-true', 'condition-false']);
const terminalPhases = new Set(['initial-match', 'reevaluated-match', 'timeout', 'error', 'aborted']);

function addOutcomes(input, allowed, outcomes, { rejectDuplicates = false } = {}) {
  if (!Array.isArray(input) || input.length > allowed.size * outcomePhases.size) {
    throw new TypeError('GUI待機結果の件数が不正です。');
  }
  for (const entry of input) {
    if (!entry || !allowed.has(entry.key) || !outcomePhases.has(entry.phase)
        || Object.keys(entry).some((key) => !['key', 'phase'].includes(key))) {
      throw new TypeError('GUI待機結果の位置または種別が不正です。');
    }
    const id = entry.key + '\\n' + entry.phase;
    if (rejectDuplicates && outcomes.has(id)) throw new TypeError('GUI待機結果が重複しています。');
    outcomes.set(id, { key: entry.key, phase: entry.phase });
  }
}

const sortedOutcomes = (outcomes) => [...outcomes.values()]
  .sort((a, b) => a.key.localeCompare(b.key, 'en') || a.phase.localeCompare(b.phase, 'en'));

// 局所の waitFor が注入された状態待機へ述語を渡す場合だけ呼出し関係を固定する。
export function createGuiWaitForwarding(file, source, candidates) {
  const relevant = candidates.filter(({ helper }) => ['waitFor', 'waitForState'].includes(helper));
  if (!relevant.some(({ helper }) => helper === 'waitForState')) return new Map();
  const calls = describeGuiWaitCallContexts(file, source, relevant);
  const delegates = calls.filter(({ helper, purpose, arguments: args, binding }) =>
    helper === 'waitForState' && purpose === 'waitFor' && args[0] === 'predicate'
      && binding?.kind === 'parameter' && binding.value === 'waitForState');
  const result = new Map();
  for (const caller of calls) {
    if (caller.helper !== 'waitFor' || caller.binding?.kind !== 'local' || !caller.binding.value) continue;
    const value = caller.binding.value;
    const offset = source.indexOf(value);
    if (offset < 0 || source.indexOf(value, offset + 1) >= 0) continue;
    const first = source.slice(0, offset).split('\n').length;
    const last = first + value.split('\n').length - 1;
    const matching = delegates.filter(({ line }) => line >= first && line <= last);
    if (matching.length !== 1) continue;
    const key = file + ':' + matching[0].line;
    const callers = result.get(key) ?? new Set();
    callers.add(file + ':' + caller.line);
    result.set(key, callers);
  }
  return result;
}

// while の条件と待機位置が構文木で一意に対応する一行の条件だけを計測候補にする。
export function createGuiWaitLoopConditions(file, source, candidates) {
  if (!candidates.length) return new Map();
  const direct = describeDirectWaitContexts(file, source, candidates);
  const embedded = describeEmbeddedDirectWaitContexts(file, source, candidates);
  const entries = [...direct, ...embedded.entries];
  const lines = source.split(/\r?\n/u);
  const result = new Map();
  for (const entry of entries) {
    if (entries.filter(({ line }) => line === entry.line).length !== 1) continue;
    const loop = entry.loop;
    if (loop?.type !== 'WhileStatement' || !loop.condition || /[\r\n]/u.test(loop.condition)) continue;
    const header = lines[loop.line - 1]?.trim();
    if (!header || header.length > 10000 || header.includes('$' + '{') || header.includes('__ataraxiaGuiWaitTrace')) continue;
    const prefix = header.match(/^while\s*\(\s*/u)?.[0];
    if (!prefix || !header.slice(prefix.length).startsWith(loop.condition)) continue;
    const end = prefix.length + loop.condition.length;
    if (!/^\s*\)/u.test(header.slice(end))) continue;
    const offset = loop.line - entry.line;
    if (!Number.isSafeInteger(offset) || offset > 0 || offset < -1000) continue;
    result.set(file + ':' + entry.line, { offset, header, start: prefix.length, end });
  }
  return result;
}

// 診断用の原文は所有一時領域だけに置き、保存する結果には位置だけを残す。
export async function createGuiWaitTraceManifest(root) {
  const population = await collectWaitPopulation();
  const selected = population.filter(({ file }) => /^src\/electron\/[\w-]+\.js$/u.test(file));
  const sites = [], hashes = [];
  for (const file of [...new Set([...selected.map((entry) => entry.file),
    'src/electron/gui-smoke-wait-trace.js', 'src/electron/gui-smoke-focus-audit.js',
    'src/electron/gui-smoke-main-wait-trace.js', 'src/electron/gui-smoke-state-wait.js',
    'scripts/gui-wait-trace-manifest.js', 'scripts/test-wait-contexts.js', 'src/electron/gui-smoke-window-controller.js',
    'tests-node/run-electron-hidden-ui-smoke.js', 'tests-node/run-electron-gui-smoke.js'])].sort()) {
    const source = await readFile(path.join(root, file), 'utf8');
    hashes.push([file, createHash('sha256').update(source).digest('hex')]);
    const lines = source.split(/\r?\n/u).map((line) => line.trim());
    const candidates = selected.filter((entry) => entry.file === file);
    const forwarding = file.startsWith('src/electron/gui-smoke-')
      ? createGuiWaitForwarding(file, source, candidates.filter(({ type }) => type === 'indirect')) : new Map();
    const loops = file.startsWith('src/electron/')
      ? createGuiWaitLoopConditions(file, source, candidates.filter(({ type }) => type === 'direct')) : new Map();
    for (const { line } of candidates) {
      const key = file + ':' + line;
      const callers = forwarding.get(key);
      const loop = loops.get(key);
      sites.push({ key, context: Array.from({ length: 7 }, (_, index) => lines[line - 4 + index] ?? ''),
        ...(callers?.size ? { forwardedFrom: [...callers].sort() } : {}), ...(loop ? { loop } : {}) });
    }
  }
  const populationSha256 = summarizeWaitPopulation(population).sha256;
  const filesSha256 = createHash('sha256').update(JSON.stringify(hashes)).digest('hex');
  return { populationSha256, filesSha256, sites };
}

export function summarizeGuiWaitTrace(output, manifest) {
  const allowed = new Set(manifest.sites.map(({ key }) => key)), observed = new Set(), outcomes = new Map();
  let dropped = false;
  for (const line of output.split(/\r?\n/u).filter((entry) => entry.startsWith('GUI_WAIT_TRACE_HIT:'))) {
    const hit = JSON.parse(line.slice('GUI_WAIT_TRACE_HIT:'.length));
    if (typeof hit.dropped !== 'boolean' || !Array.isArray(hit.keys)
        || hit.keys.some((key) => !allowed.has(key))) throw new TypeError('GUI待機診断の観測位置が不正です。');
    dropped ||= hit.dropped;
    for (const key of hit.keys) observed.add(key);
    if (hit.outcomes !== undefined) addOutcomes(hit.outcomes, allowed, outcomes);
  }
  return { populationSha256: manifest.populationSha256, filesSha256: manifest.filesSha256,
    observedKeys: [...observed].sort(), unobservedLocations: allowed.size - observed.size, dropped,
    outcomes: sortedOutcomes(outcomes) };
}

// GUI記録は成功した全体スモークと現行の原文指紋に一致する場合だけ採用する。
export function validateGuiWaitTraceReports(input, manifest) {
  const reports = Array.isArray(input) ? input : [input];
  if (!reports.length || reports.length > 1000 || !Array.isArray(manifest?.sites)
      || !/^[a-f0-9]{64}$/u.test(manifest.populationSha256 ?? '')
      || !/^[a-f0-9]{64}$/u.test(manifest.filesSha256 ?? '')) {
    throw new TypeError('GUI待機記録数が不正です。');
  }
  const allowed = new Set();
  for (const { key } of manifest.sites) {
    if (typeof key !== 'string' || !/^src\/electron\/[\w-]+\.js:[1-9]\d*$/u.test(key) || allowed.has(key)) {
      throw new TypeError('GUI待機候補が不正または重複しています。');
    }
    allowed.add(key);
  }
  const observed = new Set(), outcomes = new Map();
  for (const report of reports) {
    if (!report || report.smokePassed !== true || report.dropped !== false || report.platform !== 'win32'
        || typeof report.node !== 'string' || !/^v\d+\.\d+\.\d+$/u.test(report.node)
        || typeof report.recordedAt !== 'string' || !Number.isFinite(Date.parse(report.recordedAt))
        || new Date(report.recordedAt).toISOString() !== report.recordedAt
        || report.populationSha256 !== manifest.populationSha256 || report.filesSha256 !== manifest.filesSha256
        || !Array.isArray(report.observedKeys) || !report.observedKeys.length && !report.outcomes?.length
        || report.unobservedLocations !== allowed.size - report.observedKeys.length) {
      throw new TypeError('GUI待機記録が失敗、欠落、または古い状態です。');
    }
    const local = new Set();
    for (const key of report.observedKeys) {
      if (!allowed.has(key) || local.has(key)) throw new TypeError('GUI待機の観測位置が不正または重複しています。');
      local.add(key);
      observed.add(key);
    }
    const localOutcomes = new Map();
    addOutcomes(report.outcomes ?? [], allowed, localOutcomes, { rejectDuplicates: true });
    for (const [id, entry] of localOutcomes) outcomes.set(id, entry);
  }
  return { reports: reports.length, locations: allowed.size, observedKeys: [...observed].sort(),
    unobservedLocations: allowed.size - observed.size, outcomes: sortedOutcomes(outcomes) };
}

// Node側は現行ソースで検証済みの要約を受け取り、位置の和集合だけを計上する。
export function summarizeCombinedWaitEvidence({ population, nodeSummary, guiReports, guiManifest, reviews, reviewed }) {
  const sites = new Set(population.map(({ file, line }) => file + ':' + line));
  const gui = validateGuiWaitTraceReports(guiReports, guiManifest);
  const expectedGui = new Set(population.filter(({ file }) => /^src\/electron\/[\w-]+\.js$/u.test(file))
    .map(({ file, line }) => file + ':' + line));
  if (!nodeSummary || nodeSummary.populationSha256 !== guiManifest.populationSha256
      || nodeSummary.locations !== sites.size || !Array.isArray(nodeSummary.observedKeys)
      || !Number.isSafeInteger(nodeSummary.reports) || nodeSummary.reports < 1
      || nodeSummary.observedLocations !== nodeSummary.observedKeys.length
      || new Set(nodeSummary.observedKeys).size !== nodeSummary.observedKeys.length
      || nodeSummary.observedKeys.some((key) => !sites.has(key)) || gui.observedKeys.some((key) => !sites.has(key))
      || expectedGui.size !== gui.locations || guiManifest.sites.some(({ key }) => !expectedGui.has(key))
      || nodeSummary.unobservedLocations !== sites.size - nodeSummary.observedKeys.length) {
    throw new TypeError('待機記録の母数または観測位置が一致しません。');
  }
  const nodeTimers = nodeSummary.timerObservedKeys ?? nodeSummary.observedKeys;
  const nodeEntries = nodeSummary.enteredKeys ?? [];
  const nodeConditions = nodeSummary.conditionKeys ?? [];
  if (!Array.isArray(nodeTimers) || !Array.isArray(nodeEntries) || !Array.isArray(nodeConditions)
      || [...nodeTimers, ...nodeEntries, ...nodeConditions].some((key) => !nodeSummary.observedKeys.includes(key))
      || new Set([...nodeTimers, ...nodeEntries, ...nodeConditions]).size !== nodeSummary.observedKeys.length) {
    throw new TypeError('Node待機の観測種別が一致しません。');
  }
  const timerKeys = new Set([...nodeTimers, ...gui.observedKeys]);
  const outcomeKeys = new Set(gui.outcomes.map(({ key }) => key));
  const terminalKeys = new Set(gui.outcomes.filter(({ phase }) => terminalPhases.has(phase)).map(({ key }) => key));
  const conditionKeys = new Set([...nodeConditions, ...gui.outcomes.filter(({ phase }) =>
    phase === 'condition-true' || phase === 'condition-false').map(({ key }) => key)]);
  const observedKeys = [...new Set([...timerKeys, ...nodeEntries, ...terminalKeys, ...conditionKeys])].sort();
  const summary = { populationSha256: nodeSummary.populationSha256, locations: sites.size,
    observedLocations: observedKeys.length, unobservedLocations: sites.size - observedKeys.length, observedKeys };
  return { ...summary, review: summarizeReviewedWaitTrace(summary, reviews, reviewed),
    node: { reports: nodeSummary.reports, observedLocations: nodeSummary.observedKeys.length,
      entryLocations: nodeEntries.length, conditionLocations: nodeConditions.length },
    timerObservedLocations: timerKeys.size, outcomeObservedLocations: outcomeKeys.size,
    terminalOutcomeLocations: terminalKeys.size, conditionObservedLocations: conditionKeys.size,
    gui: { reports: gui.reports, locations: gui.locations, observedLocations: gui.observedKeys.length,
      outcomeLocations: outcomeKeys.size },
    scope: 'Node・GUIのタイマー生成、待機呼出しへの到達、関連条件の評価、GUI待機結果の位置の和集合。到達と条件評価は成功を意味しない。' };
}
