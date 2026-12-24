import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { collectModuleDependencies, findDependentTests, findDependentTestsWithCache } from './changed-module-dependencies.js';

const hash = (value) => createHash('sha256').update(value).digest('hex');
const schema = 1;
const ordered = (values) => [...values].sort();

// 解析規則の変更時には既存のグラフを再構築する。
export async function dependencyGraphPolicy() {
  const files = ['./dependency-graph-cache.js', './changed-module-dependencies.js', './source-dependency-audit.js'];
  const sources = [];
  for (const file of files) sources.push(await readFile(new URL(file, import.meta.url), 'utf8'));
  return hash(JSON.stringify(sources.map((source) => source.replace(/\r\n/gu, '\n'))));
}

function validSnapshot(snapshot, policy, inventory, sourceFiles) {
  if (!snapshot || snapshot.schema !== schema || snapshot.policy !== policy || !Array.isArray(snapshot.files)
      || !Array.isArray(snapshot.inventory) || JSON.stringify(snapshot.inventory) !== JSON.stringify(inventory)
      || snapshot.files.length !== sourceFiles.length) return false;
  const { checksum, ...payload } = snapshot;
  if (checksum !== hash(JSON.stringify(payload))) return false;
  const available = new Set(inventory);
  return snapshot.files.every((entry, index) => Array.isArray(entry) && entry.length === 3
    && entry[0] === sourceFiles[index] && typeof entry[1] === 'string' && /^[0-9a-f]{64}$/u.test(entry[1])
    && Array.isArray(entry[2]) && entry[2].every((dependency) => available.has(dependency)));
}

// ファイル集合が変わると参照解決も変わり得るため、全ソースを再解析する。
export function updateDependencyGraph({ sources, changedPaths = [], previous, policy }) {
  if (typeof policy !== 'string' || !policy || !(sources instanceof Map)) throw new TypeError('依存グラフの入力が不正です。');
  const sourceFiles = ordered(sources.keys());
  const inventory = ordered(new Set([...sourceFiles, ...changedPaths]));
  const available = new Set(inventory);
  const reusable = validSnapshot(previous, policy, inventory, sourceFiles);
  const files = [];
  const importers = new Map();
  let parsed = 0;
  for (const [index, file] of sourceFiles.entries()) {
    const source = sources.get(file);
    const fingerprint = hash(source);
    const old = reusable ? previous.files[index] : null;
    const dependencies = old?.[1] === fingerprint ? old[2] : collectModuleDependencies(file, source, available);
    if (!old || old[1] !== fingerprint) parsed++;
    files.push([file, fingerprint, dependencies]);
    for (const dependency of dependencies) {
      if (!importers.has(dependency)) importers.set(dependency, new Set());
      importers.get(dependency).add(file);
    }
  }
  const payload = { schema, policy, inventory, files };
  return { importers, snapshot: { ...payload, checksum: hash(JSON.stringify(payload)) },
    mode: reusable ? 'incremental' : 'full', parsed, reused: sourceFiles.length - parsed };
}

export function createDependencyGraphStore(repositoryRoot, name = 'dependency-graph.json') {
  if (!/^[a-z0-9-]+\.json$/u.test(name)) throw new TypeError('依存グラフの保存名が不正です。');
  const directory = path.join(repositoryRoot, 'node_modules', '.cache', 'ataraxia');
  const file = path.join(directory, name);
  return {
    async read() { try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; } },
    async write(snapshot) {
      await mkdir(directory, { recursive: true });
      const temporary = path.join(directory, `dependency-graph-${randomUUID()}.tmp`);
      await writeFile(temporary, JSON.stringify(snapshot), { flag: 'wx' });
      try { await rename(temporary, file); }
      finally { await rm(temporary, { force: true }); }
    },
  };
}

// 選択結果のキャッシュが失効した場合だけグラフを更新する。保存失敗は全再構築へ戻す。
export async function findDependentTestsWithPersistentGraph({ sources, changedPaths, cache, graphStore }) {
  return findDependentTestsWithCache({ sources, changedPaths, cache, findFiles: async () => {
    let graph;
    try {
      const policy = await dependencyGraphPolicy();
      const previous = await graphStore.read();
      graph = updateDependencyGraph({ sources, changedPaths, previous, policy });
      try { await graphStore.write(graph.snapshot); } catch { /* 保存は任意。 */ }
    } catch {
      return findDependentTests({ sources, changedPaths });
    }
    return findDependentTests({ sources, changedPaths, importers: graph.importers });
  } });
}
