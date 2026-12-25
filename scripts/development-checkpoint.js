import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readPerformanceRecords } from '../tests-node/test-infrastructure/test-performance-store.js';
import { parsePlanProgress } from './development-progress.js';
import { checkpointPolicyFiles } from '../tests-node/test-infrastructure/test-source-evidence.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const hashPattern = /^[0-9a-f]{64}$/u;
const checkpointOwner = 'ataraxia-development-checkpoints-v1';
const digest = (value) => createHash('sha256').update(value).digest('hex');
const allowed = (file) => typeof file === 'string' && !file.includes('\\')
  && !file.split('/').some((part) => !part || part === '.' || part === '..')
  && (/^(?:src|scripts|tests-node|docs|configs|locales|assets|data\/default-user|\.agents\/skills)\/[\w./-]+$/u.test(file)
    || ['package.json', 'package-lock.json', 'AGENTS.md'].includes(file));
const sortedEnvironment = (environment) => JSON.stringify(Object.entries(environment).sort(([a], [b]) => a.localeCompare(b)));

function validateScope(files, items) {
  if (!Array.isArray(files) || !files.length || files.length > 50 || files.some((file) => !allowed(file))
      || new Set(files).size !== files.length || !Array.isArray(items) || !items.length || items.length > 50
      || items.some((id) => typeof id !== 'string' || !/^DEV-\d{3,}$/u.test(id)) || new Set(items).size !== items.length) {
    throw new TypeError('引き継ぎの対象または計画IDが不正です。');
  }
}

function selectPlanStates(items, states) {
  const valid = ['候補', '承認済み', '実施中', '保留', '検証済み', '完了', '対象外'];
  if (!states || items.some((id) => !valid.includes(states[id]))) throw new TypeError('計画状態が不正です。');
  return Object.fromEntries(items.map((id) => [id, states[id]]));
}

// 状態が同じでも、要求する成果・依存・受け入れ記述が変われば再確認する。
export function extractDevelopmentPlanEvidence(source) {
  if (typeof source !== 'string') throw new TypeError('計画の本文が必要です。');
  const linesById = new Map();
  for (const line of source.split(/\r?\n/u)) {
    for (const id of new Set(line.match(/(?<![A-Za-z0-9-])DEV-\d{3,}(?![A-Za-z0-9-])/gu) ?? [])) {
      const lines = linesById.get(id) ?? [];
      lines.push(line);
      linesById.set(id, lines);
    }
  }
  return Object.fromEntries([...linesById].map(([id, lines]) => [id, digest(JSON.stringify(lines))]));
}

function selectPlanEvidence(items, evidence) {
  if (!evidence || items.some((id) => !hashPattern.test(evidence[id] ?? ''))) {
    throw new TypeError('計画の根拠指紋が不足しています。');
  }
  return Object.fromEntries(items.map((id) => [id, evidence[id]]));
}

function evidenceSnapshot(records, id, inputs) {
  if (typeof id !== 'string' || !uuid.test(id) || !Array.isArray(records)) throw new TypeError('証拠IDが不正です。');
  const record = records.find((entry) => entry.id === id);
  if (!record || !['passed', 'failed', 'timeout', 'incomplete'].includes(record.status)
      || typeof record.context?.suite !== 'string') return null;
  const tests = inputs.filter(({ path }) => /^tests-node\/.+\.test\.js$/u.test(path));
  const scopeMatches = tests.length > 0 && record.context.test_definitions_stable === true
    && record.context.test_files_complete === true
    && tests.every((test) => test.sha256 && Array.isArray(record.files)
      && record.files.some((entry) => entry.file === test.path && entry.complete === true && entry.passed === true && entry.count > 0
        && entry.skipped === 0 && entry.sha256 === test.sha256));
  const sources = inputs.filter(({ path }) => !/^tests-node\/.+\.test\.js$/u.test(path));
  const sourceMatches = sources.length > 0 && record.context.source_evidence_stable === true
    && sources.every(({ path, sha256 }) => sha256 && record.context.source_evidence?.[path] === sha256);
  const failure = record.status === 'passed' ? null : record.status === 'failed'
    ? (record.counts?.fail > 0 ? 'test-failures' : 'execution-failure') : record.status;
  return { id, status: record.status, suite: record.context.suite, failure, sha256: digest(JSON.stringify(record)),
    test_scope_matches: Boolean(scopeMatches), source_scope_matches: Boolean(sourceMatches) };
}

export async function createDevelopmentCheckpoint({ files, items, recordId, records, environment, planStates, planEvidence, read }) {
  validateScope(files, items);
  const inputs = [];
  for (const file of [...files].sort()) {
    const contents = await read(file);
    inputs.push({ path: file, sha256: contents === null ? null : digest(contents) });
  }
  const evidence = evidenceSnapshot(records, recordId, inputs);
  if (!evidence) throw new Error('指定した検証記録がありません。');
  return { schema_version: 2, items: [...items], plan_states: selectPlanStates(items, planStates),
    plan_evidence: selectPlanEvidence(items, planEvidence),
    files: inputs, environment: { ...environment }, evidence };
}

export async function assessDevelopmentCheckpoint(checkpoint, { records, environment, planStates, planEvidence, read }) {
  if (checkpoint?.schema_version !== 2 || !Array.isArray(checkpoint.files)
      || !checkpoint.environment || typeof checkpoint.environment !== 'object'
      || !checkpoint.evidence || !uuid.test(checkpoint.evidence.id ?? '')
      || !hashPattern.test(checkpoint.evidence.sha256 ?? '')) throw new TypeError('引き継ぎ形式が不正です。');
  validateScope(checkpoint.files.map((entry) => entry.path), checkpoint.items);
  const previousStates = selectPlanStates(checkpoint.items, checkpoint.plan_states);
  const previousEvidence = selectPlanEvidence(checkpoint.items, checkpoint.plan_evidence);
  if (checkpoint.files.some((entry) => entry.sha256 !== null && !hashPattern.test(entry.sha256 ?? ''))) {
    throw new TypeError('ファイル指紋が不正です。');
  }
  const changed = [];
  for (const entry of checkpoint.files) {
    const contents = await read(entry.path);
    if (entry.sha256 === null || contents === null || digest(contents) !== entry.sha256) changed.push(entry.path);
  }
  const evidence = evidenceSnapshot(records, checkpoint.evidence.id, checkpoint.files);
  const changedItems = checkpoint.items.filter((id) => planStates?.[id] !== previousStates[id]
    || planEvidence?.[id] !== previousEvidence[id]);
  const environmentMatches = sortedEnvironment(checkpoint.environment) === sortedEnvironment(environment);
  const evidenceMatches = evidence !== null && JSON.stringify(evidence) === JSON.stringify(checkpoint.evidence);
  const review = changed.length > 0 || changedItems.length > 0 || !environmentMatches || !evidenceMatches
    || evidence?.status !== 'passed' || !evidence.test_scope_matches || !evidence.source_scope_matches;
  const broadReview = changedItems.length > 0 || !environmentMatches || !evidenceMatches
    || evidence?.status !== 'passed' || !evidence.test_scope_matches || !evidence.source_scope_matches;
  return { status: review ? 'review' : 'unchanged', items: checkpoint.items, changed_files: changed,
    changed_items: changedItems,
    revalidation_paths: broadReview ? checkpoint.files.map((entry) => entry.path) : changed,
    environment_matches: environmentMatches, evidence_matches: evidenceMatches, evidence_status: evidence?.status ?? 'missing',
    failure: evidence?.failure ?? null,
    test_scope_matches: evidence?.test_scope_matches ?? false, source_scope_matches: evidence?.source_scope_matches ?? false };
}

async function readWorkspaceFile(file) {
  if (!allowed(file)) throw new TypeError('対象外のパスです。');
  const target = path.join(root, file);
  try {
    const info = await lstat(target);
    const actual = await realpath(target);
    if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > 8 * 1024 * 1024
        || path.relative(root, actual).split(path.sep).join('/') !== file) throw new Error('資料の実パスまたはサイズが不正です。');
    return await readFile(actual);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

async function checkpointDirectory(create = false) {
  const runtime = path.join(root, 'runtime');
  if (create) try { await mkdir(runtime); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  const runtimeInfo = await lstat(runtime);
  if (!runtimeInfo.isDirectory() || runtimeInfo.isSymbolicLink() || await realpath(runtime) !== runtime) {
    throw new Error('実行記録のルートが不正です。');
  }
  const directory = path.join(runtime, 'development-checkpoints');
  let created = false;
  if (create) try { await mkdir(directory); created = true; } catch (error) { if (error.code !== 'EEXIST') throw error; }
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink() || await realpath(directory) !== directory) {
    throw new Error('引き継ぎ記録先が不正です。');
  }
  const marker = path.join(directory, '.owner');
  if (created) await writeFile(marker, checkpointOwner, { flag: 'wx' });
  const markerInfo = await lstat(marker);
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink() || markerInfo.nlink !== 1
      || await readFile(marker, 'utf8') !== checkpointOwner) throw new Error('引き継ぎ記録の所有マーカーが不正です。');
  return directory;
}

async function saveCheckpoint(checkpoint) {
  const directory = await checkpointDirectory(true);
  const id = randomUUID();
  await writeFile(path.join(directory, id + '.json'), JSON.stringify({ id, checkpoint }) + '\n', { flag: 'wx' });
  return id;
}

async function readCheckpoint(id) {
  if (!uuid.test(id ?? '')) throw new TypeError('引き継ぎ記録IDが不正です。');
  const directory = await checkpointDirectory();
  const target = path.join(directory, id + '.json');
  const info = await lstat(target);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > 256 * 1024) throw new Error('引き継ぎ記録が不正です。');
  const entry = JSON.parse(await readFile(target, 'utf8'));
  if (entry.id !== id) throw new Error('引き継ぎ記録IDが一致しません。');
  return entry.checkpoint;
}

function currentEnvironment() {
  const settings = Object.entries(process.env).filter(([key]) => key.startsWith('NODE_') || key.startsWith('ATARAXIA_')
    || ['TZ', 'LANG', 'LC_ALL'].includes(key)).sort();
  return { node: process.version, platform: process.platform, arch: process.arch,
    settings_sha256: digest(JSON.stringify([settings, process.execArgv])) };
}

async function main(args) {
  const { records } = await readPerformanceRecords(path.join(root, 'runtime', 'test-performance'));
  const planSource = await readFile(path.join(root, 'docs/DEVELOPMENT_PLAN.md'), 'utf8');
  const archive = await readFile(path.join(root, 'docs/DEVELOPMENT_EXECUTION_HISTORY.md'), 'utf8');
  const plan = parsePlanProgress(planSource, archive);
  const planStates = Object.fromEntries(plan.items.map(({ id, state }) => [id, state]));
  const planEvidence = extractDevelopmentPlanEvidence(planSource);
  const archivedIds = plan.items.filter(({ state }) => ['完了', '対象外'].includes(state)).map(({ id }) => id);
  const archivedEvidence = extractDevelopmentPlanEvidence(archive);
  for (const id of archivedIds) if (archivedEvidence[id]) planEvidence[id] = archivedEvidence[id];
  const common = { records, planStates, planEvidence,
    environment: currentEnvironment(), read: readWorkspaceFile };
  if (args[0] === 'verify' && (args.length === 1 || (args.length === 3 && args[1] === '--saved'))) {
    let checkpoint;
    if (args.length === 3) checkpoint = await readCheckpoint(args[2]);
    else {
      let input = '';
      for await (const chunk of process.stdin) {
        input += chunk.toString('utf8');
        if (input.length > 256 * 1024) throw new Error('入力が上限を超えました。');
      }
      checkpoint = JSON.parse(input);
    }
    const result = await assessDevelopmentCheckpoint(checkpoint, common);
    process.stdout.write(JSON.stringify(result) + '\n');
    if (result.status !== 'unchanged') process.exitCode = 2;
    return;
  }
  if (args[0] !== 'capture') throw new TypeError('capture または verify を指定してください。');
  const files = [], items = [];
  let recordId;
  let save = false;
  for (let index = 1; index < args.length; index++) {
    const flag = args[index];
    if (flag === '--save' && !save) { save = true; continue; }
    const value = args[++index];
    if (!value || value.startsWith('--')) throw new TypeError('引数の値が必要です。');
    if (flag === '--file') files.push(value);
    else if (flag === '--item') items.push(value);
    else if (flag === '--record' && recordId === undefined) recordId = value;
    else throw new TypeError('引数が不正です。');
  }
  if (!files.length) throw new TypeError('--file を指定してください。');
  if (items.some((id) => !plan.items.some((item) => item.id === id))) throw new TypeError('未知の計画IDです。');
  const checkpoint = await createDevelopmentCheckpoint({ ...common, files: [...new Set([...files, ...checkpointPolicyFiles])], items, recordId });
  if (save) {
    const id = await saveCheckpoint(checkpoint);
    process.stderr.write('引き継ぎ記録ID ' + id + '\n');
  }
  process.stdout.write(JSON.stringify(checkpoint) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try { await main(process.argv.slice(2)); }
  catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 2; }
}
