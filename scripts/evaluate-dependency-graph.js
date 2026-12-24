import { randomUUID } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { buildModuleImporters, discoverModuleSources, findDependentTests, findUnboundedRuntimeImports } from '../tests-node/test-infrastructure/changed-module-dependencies.js';
import { createDependencyGraphStore, dependencyGraphPolicy, updateDependencyGraph } from '../tests-node/test-infrastructure/dependency-graph-cache.js';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../tests-node/support/owned-workflow-workspace.js';
import { systemBusyFraction } from '../tests-node/test-infrastructure/test-performance-observation.js';
import { readSystemCpuTimes } from '../tests-node/test-infrastructure/test-performance-store.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = await discoverModuleSources(root);
const changedFile = 'src/domain/conversation-quote.js';
const dependency = 'src/presentation/conversation-timestamp.js';
if (!sources.has(changedFile) || !sources.has(dependency)) throw new Error('比較対象のソースがありません。');
const changed = new Map(sources);
changed.set(changedFile, sources.get(changedFile) + "\nimport '../presentation/conversation-timestamp.js';\n");
const policy = await dependencyGraphPolicy();
const canonical = (graph) => JSON.stringify([...graph].map(([file, entries]) => [file, [...entries].sort()])
  .sort(([a], [b]) => a.localeCompare(b)));
const reference = canonical(buildModuleImporters({ sources: changed }));
const seed = updateDependencyGraph({ sources, policy }).snapshot;
const scenarios = [
  'src/electron/gui-smoke-media.js', 'src/electron/gui-smoke-settings-search.js',
  'src/application/conversation-application.js', 'src/electron/react-session-row.js',
  'src/electron/styles.css', 'src/electron/index.html', 'src/electron/project-ipc.js',
  'src/electron/settings-search.js', 'src/domain/role-contract.js',
  'src/composition/role-contract-loader.js', 'src/electron/gui-smoke-feature-port.js', 'locales/ja.json',
];
const checked = [];
for (const file of scenarios) {
  if (!sources.has(file) && file !== 'locales/ja.json') throw new Error(`比較対象がありません: ${file}`);
  const variant = new Map(sources);
  if (variant.has(file)) {
    const suffix = file.endsWith('.js') ? ['\nvoid ', 'import', "('../presentation/conversation-timestamp.js');\n"].join('')
      : file.endsWith('.css') ? '\n/* synthetic graph change */\n' : '\n<!-- synthetic graph change -->\n';
    variant.set(file, variant.get(file) + suffix);
  }
  const options = { sources: variant, changedPaths: [file] };
  const incremental = updateDependencyGraph({ ...options, previous: seed, policy });
  const full = buildModuleImporters(options);
  if (canonical(incremental.importers) !== canonical(full)
      || JSON.stringify(findDependentTests({ ...options, importers: incremental.importers }))
        !== JSON.stringify(findDependentTests({ ...options, importers: full }))) {
    throw new Error(`依存グラフまたは選択結果が不一致です: ${file}`);
  }
  checked.push(file);
}
for (const variant of [
  new Map(sources).set('src/domain/synthetic-new.js', 'export const value = 1;'),
  new Map([...sources].filter(([file]) => file !== changedFile)),
  new Map([...sources].map(([file, text]) => [file === changedFile ? 'src/domain/synthetic-renamed.js' : file, text])),
]) {
  const graph = updateDependencyGraph({ sources: variant, previous: seed, policy });
  if (graph.mode !== 'full' || canonical(graph.importers) !== canonical(buildModuleImporters({ sources: variant }))) {
    throw new Error('追加・削除・改名時の再構築が不一致です。');
  }
}
const unknown = new Map(sources).set(changedFile,
  sources.get(changedFile) + ['\nvoid ', 'import', '(unknownModulePath);\n'].join(''));
if (!findUnboundedRuntimeImports(unknown).includes(changedFile)) throw new Error('未知依存を検出できません。');
const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
try {
  const base = createDependencyGraphStore(workspace.path, 'base.json');
  const output = createDependencyGraphStore(workspace.path, 'output.json');
  await base.write(updateDependencyGraph({ sources, policy }).snapshot);
  const results = [];
  for (const order of [['full', 'incremental'], ['incremental', 'full'], ['full', 'incremental']]) {
    for (const mode of order) {
      const before = readSystemCpuTimes();
      const started = performance.now();
      const previous = mode === 'incremental' ? await base.read() : null;
      const result = updateDependencyGraph({ sources: changed, previous, policy });
      await output.write(result.snapshot);
      const elapsed_ms = Math.round(performance.now() - started);
      const busy = systemBusyFraction(before, readSystemCpuTimes());
      if (canonical(result.importers) !== reference || result.mode !== mode) throw new Error('依存グラフの比較が一致しません。');
      results.push({ mode, elapsed_ms, system_busy_fraction: busy, parsed: result.parsed, reused: result.reused });
    }
  }
  process.stdout.write(JSON.stringify({ files: sources.size, results, graph_equal: true, checked,
    inventory_change_fallbacks: 3, unknown_dependency_detected: true,
    note: '逐次実行。システム負荷には測定自身も含まれ、外部負荷への帰属はできません。' }) + '\n');
} finally { await removeOwnedWorkspace(workspace, true); }
