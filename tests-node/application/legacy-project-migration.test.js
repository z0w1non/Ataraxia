import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createLegacyProjectMigrationApplyUseCase as createApplyUseCase,
  createLegacyProjectMigrationPlanUseCase as createPlanUseCase } from '../../src/application/legacy-project-migration.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';

const createLegacyProjectMigrationPlanUseCase = (options) => createPlanUseCase({ pathApi: path, hashText: hashUtf8Sha256, ...options });
const createLegacyProjectMigrationApplyUseCase = (options) => createApplyUseCase({ pathApi: path, hashText: hashUtf8Sha256, ...options });

test('migration planning scans only the explicitly supplied roots and remains read-only', async () => {
  const calls = [];
  const planLegacyProjects = createLegacyProjectMigrationPlanUseCase({
    async scanProjects(root, options) {
      calls.push([root, options ?? {}]);
      return root.endsWith(`${path.sep}old`)
        ? [{ name: 'Alpha', isDirectory: true, isSymbolicLink: false, fileCount: 2, byteLength: 16, sha256: 'a'.repeat(64) }]
        : [];
    },
  });
  const result = await planLegacyProjects({ sourceRoot: path.resolve('old'), destinationRoot: path.resolve('new') });
  assert.equal(result.copyCandidateCount, 1);
  assert.deepEqual(calls, [[path.resolve('old'), {}], [path.resolve('new'), { allowMissing: true }]]);
});

test('does not inspect any path until both explicit absolute roots pass validation', async () => {
  let scans = 0;
  const planLegacyProjects = createLegacyProjectMigrationPlanUseCase({ scanProjects: async () => { scans += 1; return []; } });
  await assert.rejects(planLegacyProjects({ sourceRoot: path.resolve('old'), destinationRoot: 'relative' }), /absolute/u);
  assert.equal(scans, 0);
});

test('Application migration planning requires injected path semantics before invoking the scanner', async () => {
  const source = await readFile(new URL('../../src/application/legacy-project-migration.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /from\s+['"]node:path/u);
  let scans = 0;
  assert.throws(() => createPlanUseCase({ scanProjects: async () => { scans += 1; return []; } }), /path/u);
  assert.throws(() => createPlanUseCase({ scanProjects: async () => { scans += 1; return []; }, pathApi: path }), /SHA-256/u);
  assert.equal(scans, 0);
});

test('rejects overlapping source and destination roots before scanning either tree', async () => {
  let scans = 0;
  const planLegacyProjects = createLegacyProjectMigrationPlanUseCase({ scanProjects: async () => { scans += 1; return []; } });
  const sourceRoot = path.resolve('legacy-projects');
  await assert.rejects(planLegacyProjects({ sourceRoot, destinationRoot: path.join(sourceRoot, 'nested') }), /disjoint/u);
  assert.equal(scans, 0);
});

test('registers separate dry-run and explicitly confirmed copy-only migration commands', async () => {
  const manifest = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
  const command = await readFile(new URL('../../scripts/plan-legacy-project-migration.js', import.meta.url), 'utf8');
  assert.equal(manifest.scripts['migration:legacy-projects:plan'], 'node scripts/plan-legacy-project-migration.js');
  assert.equal(manifest.scripts['migration:legacy-projects:apply'], 'node scripts/plan-legacy-project-migration.js');
  assert.equal(manifest.scripts['migration:legacy-projects:recover'], 'node scripts/plan-legacy-project-migration.js');
  assert.match(command, /mode:\s*'dry-run'/u);
  assert.match(command, /--expected-plan-sha256/u);
  assert.match(command, /if\s*\(apply\)/u);
  assert.match(command, /copyLegacyProject/u);
  assert.match(command, /--recover-incomplete/u);
  assert.match(command, /recoverIncompleteLegacyProject/u);
});

test('migration apply refuses a stale reviewed plan before it invokes any writer', async () => {
  let writes = 0;
  const apply = createLegacyProjectMigrationApplyUseCase({
    scanProjects: async (root) => root.endsWith(`${path.sep}old`)
      ? [{ name: 'Alpha', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 2, sha256: 'a'.repeat(64) }]
      : [],
    copyProject: async () => { writes += 1; },
  });
  await assert.rejects(apply({ sourceRoot: path.resolve('old'), destinationRoot: path.resolve('new'),
    expectedPlanSha256: '0'.repeat(64) }), { code: 'MIGRATION_PLAN_STALE' });
  assert.equal(writes, 0);
});

test('migration apply copies only plan candidates and leaves conflicts untouched', async () => {
  const sourceRoot = path.resolve('old');
  const destinationRoot = path.resolve('new');
  const sourceProjects = [
    { name: 'Alpha', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 2, sha256: 'a'.repeat(64) },
    { name: 'Beta', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 1, sha256: 'b'.repeat(64) },
  ];
  const scanProjects = async (root) => root === sourceRoot ? sourceProjects
    : [{ name: 'Beta', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 1, sha256: 'b'.repeat(64) }];
  const plan = await createLegacyProjectMigrationPlanUseCase({ scanProjects })({ sourceRoot, destinationRoot });
  const copied = [];
  const apply = createLegacyProjectMigrationApplyUseCase({ scanProjects, copyProject: async (request) => copied.push(request.project.name) });
  const result = await apply({ sourceRoot, destinationRoot, expectedPlanSha256: plan.planSha256 });
  assert.deepEqual(copied, ['Alpha']);
  assert.deepEqual(result.copiedProjectNames, ['Alpha']);
  assert.equal(result.conflictCount, 1);
});

test('a later copy failure reports completed projects and stops before remaining projects', async () => {
  const sourceRoot = path.resolve('old');
  const destinationRoot = path.resolve('new');
  const sourceProjects = ['Alpha', 'Beta', 'Gamma'].map((name) => ({
    name, isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 2, sha256: 'a'.repeat(64),
  }));
  const scanProjects = async (root) => root === sourceRoot ? sourceProjects : [];
  const plan = await createLegacyProjectMigrationPlanUseCase({ scanProjects })({ sourceRoot, destinationRoot });
  const failure = Object.assign(new Error('copy failed'), { code: 'EACCES' });
  const attempted = [];
  const apply = createLegacyProjectMigrationApplyUseCase({ scanProjects, copyProject: async ({ project }) => {
    attempted.push(project.name);
    if (project.name === 'Beta') throw failure;
  } });
  await assert.rejects(apply({ sourceRoot, destinationRoot, expectedPlanSha256: plan.planSha256 }), (error) => {
    assert.equal(error.code, 'MIGRATION_APPLY_INCOMPLETE');
    assert.deepEqual(error.copiedProjectNames, ['Alpha']);
    assert.equal(error.failedProjectName, 'Beta');
    assert.equal(error.cause, failure);
    return true;
  });
  assert.deepEqual(attempted, ['Alpha', 'Beta']);
});
