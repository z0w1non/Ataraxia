import { pathToFileURL } from 'node:url';
import { findDependentTests, findSharedChangedDependencies, findUnboundedRuntimeImports } from '../tests-node/test-infrastructure/changed-module-dependencies.js';

// 合成した依存グラフと変異関数を逐次実行し、全件と選択の失敗検出を比較する。
export function evaluateSelectionMutations() {
  // 疑似依存を実モジュールの参照として静的監査に拾わせない。
  const imported = (specifier, names = '') => names ? ['import', ` { ${names} } `, 'from ', JSON.stringify(specifier), '; export { ', names, ' };'].join('')
    : ['import ', JSON.stringify(specifier), ';'].join('');
  const sources = new Map([
    ['src/domain/limit.js', 'export const limit = n => Math.min(n, 10);'],
    ['src/domain/policy.js', 'export const allow = x => x === "read";'],
    ['src/domain/format.js', 'export const format = x => `[${x}]`;'],
    ['src/application/first.js', imported('../domain/policy.js', 'allow')],
    ['src/application/second.js', imported('../domain/policy.js', 'allow')],
    ['tests-node/domain/limit.test.js', imported('../../src/domain/limit.js')],
    ['tests-node/domain/policy.test.js', imported('../../src/domain/policy.js')],
    ['tests-node/domain/format.test.js', imported('../../src/domain/format.js')],
    ['tests-node/application/first.test.js', imported('../../src/application/first.js')],
  ]);
  const correct = { limit: (n) => Math.min(n, 10), allow: (x) => x === 'read', format: (x) => `[${x}]` };
  const tests = new Map([
    ['domain/limit.test.js', (api) => api.limit(20) === 10],
    ['domain/policy.test.js', (api) => api.allow('write') === false],
    ['domain/format.test.js', (api) => api.format('x') === '[x]'],
    ['application/first.test.js', (api) => api.allow('read') === true],
  ]);
  const variants = [
    { id: 'limit', path: 'src/domain/limit.js', mutant: { limit: (n) => n } },
    { id: 'policy', path: 'src/domain/policy.js', mutant: { allow: () => true } },
    { id: 'format', path: 'src/domain/format.js', mutant: { format: (x) => x } },
    { id: 'dynamic', path: 'src/domain/limit.js', mutant: { limit: (n) => n }, dynamic: true },
  ];
  if (![...tests.values()].every((test) => test(correct))) throw new Error('Synthetic baseline failed.');
  return variants.map(({ id, path, mutant, dynamic }) => {
    const graph = new Map(sources);
    if (dynamic) graph.set('src/application/loader.js', ['export const load = name => ', 'import', '(name);'].join(''));
    const fallback = findUnboundedRuntimeImports(graph).length > 0
      || findSharedChangedDependencies({ sources: graph, changedPaths: [path] }).length > 0;
    const selected = fallback ? [...tests.keys()] : findDependentTests({ sources: graph, changedPaths: [path] });
    const detects = (names) => names.some((name) => !tests.get(name)?.({ ...correct, ...mutant }));
    return { id, fallback, full_count: tests.size, selected_count: selected.length,
      full_detected: detects([...tests.keys()]), selected_detected: detects(selected) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(evaluateSelectionMutations())}\n`);
}
