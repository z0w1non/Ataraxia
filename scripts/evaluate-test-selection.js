import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { discoverNodeTestFiles, selectNodeTestsForChanges } from '../tests-node/node-test-suite-selection.js';
import { discoverModuleSources, findDependentTests, assessTestSelection } from '../tests-node/test-infrastructure/changed-module-dependencies.js';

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
  { id: 'deleted-module', path: 'src/electron/gui-smoke-feature-plan.js', deleted: true, fallback: true, expected: testFiles },
  { id: 'unmapped', path: 'src/unmapped-example.js', expected: testFiles, fallback: true },
];
const results = cases.map(({ id, path: changedPath, expected, deleted, fallback }) => {
  const started = performance.now();
  const mapped = selectNodeTestsForChanges({ catalog, testFiles, repositoryRoot: root, changedPaths: [changedPath],
    isPresent: (file) => !deleted || file !== changedPath });
  const currentSources = deleted ? new Map(sources) : sources;
  if (deleted) currentSources.delete(changedPath);
  const dependent = findDependentTests({ sources: currentSources, changedPaths: [changedPath] });
  const assessment = assessTestSelection({ selected: [...mapped.files, ...dependent], expected, inventoryCount: testFiles.length });
  return { id, ...assessment, fallback: mapped.fallback, elapsed_ms: Math.round(performance.now() - started),
    passed: assessment.passed && (fallback === undefined || mapped.fallback === fallback) };
});
console.log(JSON.stringify({ node: process.version, platform: process.platform, results }, null, 2));
if (results.some(({ passed }) => !passed)) process.exitCode = 1;
