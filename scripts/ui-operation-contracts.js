import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runFocusedGuiSmoke } from '../src/electron/gui-smoke-feature-plan.js';
import { INTERACTION_OPERATION_STEPS } from '../src/electron/gui-smoke-interaction-measurements.js';

const surfaces = new Set(['projects', 'conversation', 'input', 'settings', 'dialogs', 'menus']);
const text = (value) => typeof value === 'string' && value.trim().length > 0;

// 専用検証の実行順と操作ポートの両方に存在する段階だけを参照可能にする。
export async function collectFocusedUiSmokeChecks(features, portSource) {
  const implemented = new Set([...portSource.matchAll(/\bcase '([a-z][a-z-]*)':/gu)].map((match) => match[1]));
  const checks = new Set();
  for (const feature of new Set(features)) {
    let result;
    try {
      result = await runFocusedGuiSmoke(feature, { perform: async () => ({ passed: true, projectName: 'audit', sessionId: 'audit' }),
        close: async () => {} });
    } catch { continue; }
    for (const { stage } of result.stages) if (implemented.has(stage)) checks.add(feature + ':' + stage);
  }
  return checks;
}

// 判定対象のうち、実際にクリックを計測する操作だけを対応付ける。
export function collectInteractionTimingChecks(source) {
  const declared = source.match(/const actions = \[([^\]]+)\]/u)?.[1] ?? '';
  const actions = [...declared.matchAll(/'([a-z-]+)'/gu)].map((match) => match[1]);
  const direct = new Set([...source.matchAll(/measureClick\('([a-z-]+)'/gu)].map((match) => match[1]));
  const scopes = source.match(/for \(const scope of \[([^\]]+)\]\)/u)?.[1] ?? '';
  if (source.includes('measureClick(`\${scope}-menu`')) {
    for (const match of scopes.matchAll(/'([a-z-]+)'/gu)) direct.add(match[1] + '-menu');
  }
  return new Set(actions.filter((action) => direct.has(action)));
}

export function collectInteractionOperationChecks(source) {
  const recorded = new Set([...source.matchAll(/recordOperation\('([a-z-]+)'/gu)].map((match) => match[1]));
  return new Set(Object.keys(INTERACTION_OPERATION_STEPS).filter((id) => recorded.has(id)));
}

// スモーク結果を拒否条件で確認する項目を抽出する。実行成功は別途確認する。
export function collectUiSmokeGateChecks(source) {
  const start = source.indexOf('const checks = {');
  const end = start < 0 ? -1 : source.indexOf('\n    };', start);
  const visibleChecks = end < 0 ? '' : source.slice(start, end);
  return new Set([
    ...[...source.matchAll(/!result\.([A-Za-z][\w]*)(?![\w?.])/gu)].map((match) => match[1]),
    ...[...source.matchAll(/!result\.([A-Za-z][\w]*)(?:\?\.|\.)([A-Za-z][\w]*)\b/gu)]
      .map((match) => match[1] + '.' + match[2]),
    ...[...source.matchAll(/!assess[A-Za-z][\w]*\(result\.([A-Za-z][\w]*)\b/gu)].map((match) => match[1]),
    ...[...source.matchAll(/\bchecks\.([A-Za-z][\w]*)\s*=(?!=)/gu)].map((match) => match[1]),
    ...[...visibleChecks.matchAll(/^      ([A-Za-z][\w]*):/gmu)].map((match) => match[1]),
  ]);
}

// 共有証拠の参照は重複の候補に留め、画面固有の結果や副作用を統合しない。
export function findUiOperationOverlapCandidates(contracts) {
  const tasks = new Map(), smoke = new Map(), checks = new Map();
  for (const item of contracts) {
    const key = `${item.surface}:${item.task.normalize('NFKC').replace(/\s+/gu, ' ').trim()}`;
    tasks.set(key, [...(tasks.get(key) ?? []), item.id]);
    for (const name of new Set(item.smoke)) smoke.set(name, [...(smoke.get(name) ?? []), item.id]);
    for (const name of new Set(item.smokeChecks ?? [])) checks.set(name, [...(checks.get(name) ?? []), item.id]);
  }
  return { same_tasks: [...tasks.values()].filter((ids) => ids.length > 1),
    shared_smoke: [...smoke].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key, ids })),
    shared_checks: [...checks].filter(([, ids]) => ids.length > 1).map(([key, ids]) => ({ key, ids })) };
}

// 未対応の判定には構造検査も含むため、操作の欠落と断定せず照合候補として返す。
export function findUnmappedUiSmokeGateCandidates(contracts, smokeChecks) {
  const mapped = new Set(contracts.flatMap((item) => item.smokeChecks ?? []));
  return [...smokeChecks].filter((check) => !mapped.has(check)).sort();
}

export async function readUiOperationContractAudit(root) {
  const contracts = JSON.parse(await readFile(path.join(root, 'tests-node/contracts/ui-operation-contracts.json'), 'utf8'));
  const testFiles = new Set();
  for (const directory of ['electron', 'application']) {
    for (const entry of await readdir(path.join(root, 'tests-node', directory), { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.test.js')) testFiles.add(directory + '/' + entry.name);
    }
  }
  const main = await readFile(path.join(root, 'src/electron/main.js'), 'utf8');
  const visibleRunner = await readFile(path.join(root, 'tests-node/run-electron-gui-smoke.js'), 'utf8');
  const smokeChecks = new Set([...collectUiSmokeGateChecks(main), ...collectUiSmokeGateChecks(visibleRunner)]);
  // checks オブジェクトの直接の合否項目も、結果プロパティ経由の項目と同様に参照できる。
  const smokeKeys = new Set([...main.matchAll(/\b(?:result|checks)\.([A-Za-z][A-Za-z0-9]*)/gu),
    ...visibleRunner.matchAll(/\bresult\.([A-Za-z][A-Za-z0-9]*)/gu)].map((match) => match[1]));
  for (const check of smokeChecks) if (!check.includes('.')) smokeKeys.add(check);
  const port = await readFile(path.join(root, 'src/electron/gui-smoke-feature-port.js'), 'utf8');
  const timingSource = await readFile(path.join(root, 'src/electron/gui-smoke-interaction-measurements.js'), 'utf8');
  const timingChecks = collectInteractionTimingChecks(timingSource);
  const operationChecks = collectInteractionOperationChecks(timingSource);
  const focusedChecks = await collectFocusedUiSmokeChecks(contracts.flatMap((item) =>
    (item.focusedSmoke ?? []).map((key) => key.split(':')[0])), port);
  const report = assessUiOperationContracts(contracts, { testFiles, smokeKeys, smokeChecks, focusedChecks, timingChecks, operationChecks, requireSmokeChecks: true });
  return { ...report, unmapped_smoke_check_candidates: findUnmappedUiSmokeGateCandidates(contracts, smokeChecks) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.length && args[0] !== '--unmapped') throw new TypeError('引数は --unmapped のみ指定できます。');
  const report = await readUiOperationContractAudit(fileURLToPath(new URL('../', import.meta.url)));
  const { unmapped_smoke_check_candidates: candidates, ...summary } = report;
  process.stdout.write(JSON.stringify({ ...summary, unmapped_candidate_count: candidates.length,
    ...(args.length ? { unmapped_smoke_check_candidates: candidates } : {}) }) + '\n');
}

// 参照の存在は操作成功の証拠にしない。実行結果は各テストとスモークで別途確認する。
export function assessUiOperationContracts(contracts, { testFiles, smokeKeys, smokeChecks = new Set(), focusedChecks = new Set(), timingChecks = new Set(), operationChecks = new Set(), requireSmokeChecks = false }) {
  if (!Array.isArray(contracts) || !contracts.length || !(testFiles instanceof Set) || !(smokeKeys instanceof Set)) {
    throw new TypeError('UI操作契約と参照一覧が必要です。');
  }
  const ids = new Set();
  const counts = {};
  const stepsBySurface = {};
  for (const item of contracts) {
    if (!/^UIOP-\d{3}$/u.test(item?.id ?? '') || ids.has(item.id) || !surfaces.has(item.surface) || !text(item.task)
        || !['hidden', 'visible'].includes(item.smokeMode)) {
      throw new TypeError('UI操作契約の識別子または画面が不正です。');
    }
    ids.add(item.id);
    for (const field of ['steps', 'expected', 'effects', 'tests']) {
      if (!Array.isArray(item[field]) || !item[field].length || !item[field].every(text)
          || new Set(item[field]).size !== item[field].length) throw new TypeError(`UI操作契約の項目が不正です。 ${item.id}/${field}`);
    }
    if (!Array.isArray(item.smoke) || !item.smoke.every(text) || new Set(item.smoke).size !== item.smoke.length
        || (item.focusedSmoke !== undefined && (!Array.isArray(item.focusedSmoke) || !item.focusedSmoke.length
          || new Set(item.focusedSmoke).size !== item.focusedSmoke.length || item.focusedSmoke.some((key) => !text(key) || !focusedChecks.has(key))))
        || (!item.smoke.length && !item.focusedSmoke && !item.interactionOperations)) throw new TypeError('UI操作契約のスモーク参照が不正です。 ' + item.id);
    if (item.interactionTimings !== undefined && (!Array.isArray(item.interactionTimings) || !item.interactionTimings.length
        || new Set(item.interactionTimings).size !== item.interactionTimings.length
        || item.interactionTimings.some((key) => !text(key) || !timingChecks.has(key)))) {
      throw new TypeError('UI操作契約の時間測定参照が不正です。 ' + item.id);
    }
    if (item.interactionOperations !== undefined && (!Array.isArray(item.interactionOperations) || !item.interactionOperations.length
        || new Set(item.interactionOperations).size !== item.interactionOperations.length
        || item.interactionOperations.some((key) => !text(key) || !operationChecks.has(key)))) {
      throw new TypeError('UI操作契約の操作手数測定参照が不正です。 ' + item.id);
    }
    if (item.tests.some((file) => !testFiles.has(file)) || item.smoke.some((key) => !smokeKeys.has(key))) {
      throw new TypeError('UI操作契約の参照がありません。 ' + item.id);
    }
    if ((requireSmokeChecks || item.smokeChecks !== undefined) && (!Array.isArray(item.smokeChecks) || (!item.smokeChecks.length && item.smoke.length > 0)
        || new Set(item.smokeChecks).size !== item.smokeChecks.length
        || item.smokeChecks.some((key) => !text(key) || !item.smoke.includes(key.split('.')[0]) || !smokeChecks.has(key))
        || requireSmokeChecks && item.smoke.some((name) => !item.smokeChecks.some((key) => key.split('.')[0] === name)))) {
      throw new TypeError('UI操作契約のスモーク判定がありません。 ' + item.id);
    }
    counts[item.surface] = (counts[item.surface] ?? 0) + 1;
    const steps = stepsBySurface[item.surface] ??= [];
    steps.push(item.steps.length);
  }
  const stepCounts = Object.fromEntries(Object.entries(stepsBySurface).map(([surface, steps]) => [surface,
    { total: steps.reduce((sum, count) => sum + count, 0), min: Math.min(...steps), max: Math.max(...steps) }]));
  return { operationCount: ids.size, surfaces: counts, stepCounts, overlap_candidates: findUiOperationOverlapCandidates(contracts),
    scope: '静的な対応付け。実行成功は別途確認する。' };
}

