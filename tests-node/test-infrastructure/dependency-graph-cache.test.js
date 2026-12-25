import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import os from 'node:os';
import { createOwnedWorkspace, removeOwnedWorkspace } from '../support/owned-workflow-workspace.js';
import { buildModuleImporters, findDependentTests } from './changed-module-dependencies.js';
import { createDependencyGraphStore, dependencyGraphPolicy, updateDependencyGraph, findDependentTestsWithPersistentGraph } from './dependency-graph-cache.js';

function graphEntries(graph) {
  return [...graph].map(([file, importers]) => [file, [...importers].sort()]).sort(([a], [b]) => a.localeCompare(b));
}

test('複合GUI依存の差分グラフは全再構築と同じ検査を選択する', () => {
  const sources = new Map([
    ['tests-node/view.test.js', "import '../src/view.js';"],
    ['src/view.js', "import './react-row.js'; import('./ipc.js'); new URL('./view.html', import.meta.url);"],
    ['src/react-row.js', "new URL('../locales/ja.json', import.meta.url);"],
    ['src/ipc.js', "import './roles.js'; new URL('../config.json', import.meta.url);"],
    ['src/roles.js', "new URL('../configs/roles.json', import.meta.url);"],
    ['src/view.html', '<link rel="stylesheet" href="./style.css">'],
    ['src/style.css', 'body { color: red; }'],
    ['locales/ja.json', '{}'], ['config.json', '{}'], ['configs/roles.json', '{}'],
  ]);
  const initial = updateDependencyGraph({ sources, policy: 'fixture' });
  const changed = new Map(sources).set('src/style.css', 'body { color: blue; }');
  const incremental = updateDependencyGraph({ sources: changed, previous: initial.snapshot, policy: 'fixture' });
  assert.equal(incremental.parsed, 1);
  assert.deepEqual(graphEntries(incremental.importers), graphEntries(buildModuleImporters({ sources: changed })));
  for (const file of ['src/style.css', 'src/view.html', 'src/react-row.js', 'src/ipc.js',
    'src/roles.js', 'locales/ja.json', 'config.json', 'configs/roles.json']) {
    assert.deepEqual(findDependentTests({ sources: changed, changedPaths: [file], importers: incremental.importers }),
      ['view.test.js'], file);
  }
});

test('依存グラフは変更内容だけを再解析し全再構築と一致する', async () => {
  const policy = await dependencyGraphPolicy();
  const sources = new Map([
    ['src/a.js', "import './b.js';"],
    ['src/b.js', 'export const value = 1;'],
    ['src/c.js', 'export const value = 2;'],
    ['tests-node/a.test.js', "import '../src/a.js';"],
    ['src/view.html', '<link href="./style.css">'],
    ['src/style.css', 'body { background: url("./icon.png"); }'],
    ['src/icon.png', 'synthetic'],
  ]);
  const initial = updateDependencyGraph({ sources, policy });
  assert.equal(initial.mode, 'full');
  assert.equal(initial.parsed, sources.size);
  const changed = new Map(sources).set('src/a.js', "import './c.js';");
  const incremental = updateDependencyGraph({ sources: changed, previous: initial.snapshot, policy });
  assert.equal(incremental.mode, 'incremental');
  assert.equal(incremental.parsed, 1);
  assert.deepEqual(graphEntries(incremental.importers), graphEntries(buildModuleImporters({ sources: changed })));
  assert.deepEqual(findDependentTests({ sources: changed, changedPaths: ['src/c.js'], importers: incremental.importers }), ['a.test.js']);
  for (const modified of [
    new Map(changed).set('src/new.js', 'export const x = 1;'),
    new Map([...changed].filter(([file]) => file !== 'src/b.js')),
    new Map([...changed].map(([file, text]) => [file === 'src/b.js' ? 'src/renamed.js' : file, text])),
  ]) {
    const result = updateDependencyGraph({ sources: modified, previous: incremental.snapshot, policy });
    assert.equal(result.mode, 'full');
    assert.deepEqual(graphEntries(result.importers), graphEntries(buildModuleImporters({ sources: modified })));
  }
  assert.equal(updateDependencyGraph({ sources, previous: initial.snapshot, policy: policy + '-changed' }).mode, 'full');
  assert.equal(updateDependencyGraph({ sources, previous: { ...initial.snapshot, checksum: 'invalid' }, policy }).mode, 'full');
});

test('依存グラフの保存と再読取りは同じグラフを復元する', async () => {
  const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
  try {
    const sources = new Map([['src/a.js', "import './b.js';"], ['src/b.js', 'export const x = 1;']]);
    const policy = await dependencyGraphPolicy();
    const store = createDependencyGraphStore(workspace.path);
    assert.equal(await store.read(), null);
    const original = updateDependencyGraph({ sources, policy });
    await store.write(original.snapshot);
    const restored = updateDependencyGraph({ sources, policy, previous: await store.read() });
    assert.equal(restored.parsed, 0);
    assert.deepEqual(graphEntries(restored.importers), graphEntries(original.importers));
  } finally { await removeOwnedWorkspace(workspace, true); }
});

test('グラフ保存失敗と欠測でも逆依存の選択を失わない', async () => {
  const sources = new Map([['src/a.js', "import './b.js';"], ['src/b.js', ''],
    ['tests-node/a.test.js', "import '../src/a.js';"]]);
  const cache = { read: async () => null, write: async () => {} };
  const graphStore = { read: async () => ({ checksum: 'invalid' }), write: async () => { throw new Error('unavailable'); } };
  const expected = ['a.test.js'];
  assert.deepEqual((await findDependentTestsWithPersistentGraph({
    sources, changedPaths: ['src/b.js'], cache, graphStore,
  })).files, expected);
  graphStore.read = async () => { throw new Error('unavailable'); };
  assert.deepEqual((await findDependentTestsWithPersistentGraph({
    sources, changedPaths: ['src/b.js'], cache, graphStore,
  })).files, expected);
});
