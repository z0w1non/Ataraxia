import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { discoverNodeTestFiles, selectNodeTestsForChanges } from '../tests-node/node-test-suite-selection.js';
import { discoverModuleSources, findDependentTests, assessTestSelection, describeTestSelection, findUnboundedRuntimeImports, widenForUnboundedRuntimeImports, findSharedChangedDependencies, widenForSharedChangedDependencies } from '../tests-node/test-infrastructure/changed-module-dependencies.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = JSON.parse(await readFile(path.join(root, 'tests-node/test-suites.json'), 'utf8'));
const testFiles = await discoverNodeTestFiles(path.join(root, 'tests-node'));
const sources = await discoverModuleSources(root);
// 合成変更に対し、独立に指定した代表的な回帰テストを必須とする。
const cases = [
  { id: 'workflow', path: 'src/application/workflow-execution-application.js', expected: ['application/workflow-execution-application.test.js'] },
  { id: 'gui-feature', path: 'src/electron/gui-smoke-feature-plan.js', expected: ['electron/gui-smoke-evidence-contract.test.js'] },
  { id: 'shared-renderer', path: 'src/electron/project-ui.js', expected: ['electron/project-session-row-contract.test.js', 'electron/html-operation-routing-inventory.test.js'] },
  { id: 'media', path: 'src/electron/gui-smoke-media.js', expected: ['electron/gui-smoke-media.test.js'] },
  { id: 'shared-css', path: 'src/electron/styles.css', fallback: true, expected: ['electron/conversation-presentation-contract.test.js', 'electron/dialog-layout-contract.test.js'] },
  { id: 'translation', path: 'locales/ja.json', fallback: true, expected: ['electron/settings-search.test.js', 'electron/ui-localization.test.js'] },
  { id: 'ipc', path: 'src/electron/project-ipc.js', fallback: true, expected: ['electron/project-ipc.test.js', 'electron/application-config-ui-coverage.test.js'] },
  { id: 'deleted-module', path: 'src/electron/gui-smoke-feature-plan.js', deleted: true, fallback: true, expected: testFiles },
  { id: 'dynamic-import', path: 'src/application/workflow-execution-application.js', dynamic: true, fallback: true, expected: testFiles },
  { id: 'unmapped', path: 'src/unmapped-example.js', expected: testFiles, fallback: true },
];
const results = cases.map(({ id, path: changedPath, expected, deleted, dynamic, fallback }) => {
  const started = performance.now();
  const currentSources = deleted ? new Map(sources) : sources;
  if (deleted) currentSources.delete(changedPath);
  const evaluatedSources = dynamic ? new Map(currentSources) : currentSources;
  // 評価用の疑似コードを組み立て、評価器自身を実行時ローダーと誤認しない。
  if (dynamic) evaluatedSources.set('src/domain/synthetic-loader.js', ['await ', 'import', '(modulePath);'].join(''));
  const selection = selectNodeTestsForChanges({ catalog, testFiles, repositoryRoot: root, changedPaths: [changedPath],
    isPresent: (file) => dynamic || !deleted || file !== changedPath });
  const shared = findSharedChangedDependencies({ sources: currentSources, changedPaths: [changedPath] });
  const mapped = widenForSharedChangedDependencies(
    widenForUnboundedRuntimeImports(selection, testFiles, findUnboundedRuntimeImports(evaluatedSources)), testFiles, shared);
  const dependent = findDependentTests({ sources: currentSources, changedPaths: [changedPath] });
  const reasons = describeTestSelection(selection.files, dependent);
  const expectedReasons = expected === testFiles ? undefined : expected.map((file) => ({
    file, reasons: [...(reasons.find((entry) => entry.file === file)?.reasons ?? []), ...(mapped.fallback ? ['全件復帰'] : [])],
  }));
  const assessment = assessTestSelection({ selected: [...mapped.files, ...dependent], expected, inventoryCount: testFiles.length });
  return { id, ...assessment, ...(expectedReasons ? { expected_reasons: expectedReasons } : {}),
    fallback: mapped.fallback, elapsed_ms: Math.round(performance.now() - started),
    passed: assessment.passed && (fallback === undefined || mapped.fallback === fallback) };
});
console.log(JSON.stringify({ node: process.version, platform: process.platform, results }, null, 2));
if (results.some(({ passed }) => !passed)) process.exitCode = 1;
