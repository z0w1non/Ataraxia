import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { discoverNodeTestFiles } from '../node-test-suite-selection.js';
import { selectNodeTestsForExecutionPartition } from '../node-test-execution-partitions.js';
import { testEvidenceFingerprint } from './test-performance-observation.js';

// 製品コード以外の検証入力を保守的に固定する。GUIのスモーク実装は検査コードも含む。
const roots = ['tests-node', 'tests', 'scripts', 'docs', '.agents/skills', 'src/electron',
  'locales', 'assets', 'data/default-user'];
const files = ['package.json', 'package-lock.json', 'config.json', 'AGENTS.md', 'README.md'];
const digest = (value) => createHash('sha256').update(value).digest('hex');

// 23b37310 より前の直接読取を再現する比較に限り、読取初期化とその監査指紋を正規化する。
export function normalizeHistoricalAuditInputs(entries) {
  const sourceFile = 'tests-node/test-infrastructure/legacy-source-classification.test.js';
  const guardFile = 'tests-node/test-infrastructure/changed-module-dependencies.js';
  const reuseFile = 'tests-node/test-infrastructure/incremental-test-reuse.js';
  const inputs = new Map(entries);
  const source = inputs.get(sourceFile)?.toString('utf8'), guard = inputs.get(guardFile)?.toString('utf8');
  const reuse = inputs.get(reuseFile)?.toString('utf8');
  const oldLine = "const readAuditSource = (file) => readFile(file, 'utf8');";
  const newLine = "const readAuditSource = createAuditSourceReader((file) => readFile(file, 'utf8'));";
  const normalizedDigest = (text) => digest(text.replace(/\r\n/gu, '\n'));
  if (!source || !guard || !reuse || source.split(oldLine).length !== 2) throw new Error('履歴比較の読取方式が不正です。');
  const canonicalSource = source.replace(oldLine, newLine);
  const oldGuard = "['" + sourceFile + "', '" + normalizedDigest(source) + "']";
  const newGuard = "['" + sourceFile + "', '" + normalizedDigest(canonicalSource) + "']";
  if (guard.split(oldGuard).length !== 2) throw new Error('履歴比較の監査指紋が不正です。');
  const canonicalGuard = guard.replace(oldGuard, newGuard);
  const oldReuse = "['" + guardFile + "', '" + normalizedDigest(guard) + "']";
  const newReuse = "['" + guardFile + "', '" + normalizedDigest(canonicalGuard) + "']";
  if (reuse.split(oldReuse).length !== 2) throw new Error('履歴比較の再利用監査指紋が不正です。');
  return entries.map(([name, bytes]) => [name, name === sourceFile ? Buffer.from(canonicalSource)
    : name === guardFile ? Buffer.from(canonicalGuard)
    : name === reuseFile ? Buffer.from(reuse.replace(oldReuse, newReuse)) : bytes]);
}

export function fingerprintFullProfileInputs(entries) {
  if (!Array.isArray(entries) || entries.some(([name, bytes]) => typeof name !== 'string'
      || !name || !Buffer.isBuffer(bytes)) || new Set(entries.map(([name]) => name)).size !== entries.length) {
    throw new TypeError('全件測定入力が不正です。');
  }
  const ordered = [...entries].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  return digest(JSON.stringify(ordered.map(([name, bytes]) => [name, bytes.length, digest(bytes)])));
}

// 実行器が発見する全テストを照合し、生成証跡やユーザーのタスクデータは読まない。
export async function snapshotFullProfileWorkload(root, partition, { verifyDefinitions = false, historicalAuditBaseline = false } = {}) {
  if (!['regular', 'links'].includes(partition)) throw new TypeError('全件測定の区分が不正です。');
  const base = await realpath(root), entries = [];
  const testFiles = await discoverNodeTestFiles(path.join(base, 'tests-node'));
  if (!testFiles.length || testFiles.some((file) => /^(?:evidence|\.ataraxia-test-fixtures)\//u.test(file))) {
    throw new Error('全件測定のテスト一覧を確定できません。');
  }
  async function visit(relative) {
    const target = path.join(base, relative), info = await lstat(target);
    if (info.isSymbolicLink() || await realpath(target) !== target) throw new Error('全件測定入力にリンクがあります。');
    if (info.isDirectory()) {
      for (const name of (await readdir(target)).sort()) {
        if (relative === 'tests-node' && ['evidence', '.ataraxia-test-fixtures'].includes(name)) continue;
        // 製品コードを一括固定せず、GUI検査に使うソースだけを固定する。
        if (relative === 'src/electron' && name !== 'main.js' && !/^gui-smoke-[\w-]+\.js$/u.test(name)) continue;
        await visit(relative + '/' + name);
      }
    } else if (info.isFile()) entries.push([relative, await readFile(target)]);
    else throw new Error('全件測定入力は通常ファイルを指定してください。');
  }
  for (const file of [...roots, ...files]) await visit(file);
  const selected = selectNodeTestsForExecutionPartition({ partition, testFiles });
  if (!selected.files.length) throw new Error('全件測定の対象がありません。');
  const definitionNames = [...new Set([...selected.files.map((file) => 'tests-node/' + file), 'package.json',
    'tests-node/test-suites.json', 'tests-node/run-test-and-prune.js', 'tests-node/node-test-execution-partitions.js',
    'tests-node/node-test-suite-selection.js', 'tests-node/tap-failure-summary.js',
    'tests-node/test-infrastructure/node-test-performance-reporter.js'])];
  const canonical = historicalAuditBaseline ? normalizeHistoricalAuditInputs(entries) : entries;
  const definition = (inputs) => {
    const byName = new Map(inputs);
    return testEvidenceFingerprint(definitionNames.map((name) => {
      if (!byName.has(name)) throw new Error('全件測定の定義がありません。');
      return [name, byName.get(name)];
    }));
  };
  return { sha256: fingerprintFullProfileInputs(canonical), input_count: entries.length,
    test_count: testFiles.length, partition, partition_file_count: selected.files.length,
    ...(verifyDefinitions ? { raw_definition_sha256: definition(entries), canonical_definition_sha256: definition(canonical) } : {}) };
}

export function requireMatchingFullWorkloads(baseline, current) {
  const comparable = (workload) => workload && Object.fromEntries(Object.entries(workload)
    .filter(([key]) => key !== 'raw_definition_sha256'));
  if (!baseline || !current || JSON.stringify(comparable(baseline)) !== JSON.stringify(comparable(current))) {
    throw new Error('全件の検証入力が一致しません。異なるテスト定義・補助・fixtureでは同条件と判定できません。');
  }
  return baseline;
}

export function validateFullProfileRun(workload, results, evidence) {
  const result = results?.[0], record = evidence?.[0];
  if (!workload || !['regular', 'links'].includes(workload.partition) || !Array.isArray(results)
      || results.length !== 1 || !Array.isArray(evidence) || evidence.length !== 1
      || result?.suite_id !== 'all:' + workload.partition || result.test_file_count !== workload.partition_file_count
      || result.exit_code !== 0 || result.timed_out !== false || result.output_truncated !== false
      || record?.suite_id !== result.suite_id || record.stable !== true
      || typeof record.test_definitions_sha256 !== 'string' || !/^[a-f0-9]{64}$/u.test(record.test_definitions_sha256)
      || record.platform !== 'win32' || record.node !== process.version || record.arch !== process.arch) {
    throw new Error('全件測定の実行証拠が不足または不一致です。');
  }
  if (workload.raw_definition_sha256 && record.test_definitions_sha256 !== workload.raw_definition_sha256) {
    throw new Error('全件測定の実行定義と事前指紋が一致しません。');
  }
  return workload.canonical_definition_sha256 ?? record.test_definitions_sha256;
}
