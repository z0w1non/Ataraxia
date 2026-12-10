import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createLegacyProjectMigrationPlan } from '../../src/domain/legacy-project-migration.js';

test('plans only valid legacy projects, marks destination conflicts, and carries content hashes', () => {
  const plan = createLegacyProjectMigrationPlan({
    sourceRoot: 'C:/legacy/projects', destinationRoot: 'C:/userdata/Ataraxia/projects',
    sourceProjects: [
      { name: 'Alpha', isDirectory: true, isSymbolicLink: false, fileCount: 3, byteLength: 48, sha256: 'a'.repeat(64) },
      { name: 'AlreadyHere', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 10, sha256: 'b'.repeat(64) },
      { name: 'Linked', isDirectory: true, isSymbolicLink: true, fileCount: 1, byteLength: 1, sha256: 'c'.repeat(64) },
      { name: '../escape', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 1, sha256: 'd'.repeat(64) },
    ],
    destinationProjects: [{ name: 'AlreadyHere', isDirectory: true, isSymbolicLink: false }],
  });

  assert.deepEqual(plan.projects, [
    { name: 'Alpha', disposition: 'copy_candidate', fileCount: 3, byteLength: 48, sha256: 'a'.repeat(64) },
    { name: 'AlreadyHere', disposition: 'destination_conflict', fileCount: 1, byteLength: 10, sha256: 'b'.repeat(64) },
  ]);
  assert.equal(plan.copyCandidateCount, 1);
  assert.equal(plan.conflictCount, 1);
  assert.match(plan.planSha256, /^[0-9a-f]{64}$/u);
  assert.deepEqual(plan.excludedProjects, [
    { name: '../escape', reason: 'invalid_project_name' },
    { name: 'Linked', reason: 'symbolic_link' },
  ]);
  assert.equal(plan.excludedCount, 2);
  const reorderedPlan = createLegacyProjectMigrationPlan({ sourceRoot: 'C:/legacy/projects',
    destinationRoot: 'C:/userdata/Ataraxia/projects', sourceProjects: [
      { name: '../escape', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 1, sha256: 'd'.repeat(64) },
      { name: 'Linked', isDirectory: true, isSymbolicLink: true, fileCount: 1, byteLength: 1, sha256: 'c'.repeat(64) },
      { name: 'AlreadyHere', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 10, sha256: 'b'.repeat(64) },
      { name: 'Alpha', isDirectory: true, isSymbolicLink: false, fileCount: 3, byteLength: 48, sha256: 'a'.repeat(64) },
    ], destinationProjects: [{ name: 'AlreadyHere', isDirectory: true, isSymbolicLink: false }] });
  assert.equal(reorderedPlan.planSha256, plan.planSha256);
  assert.equal(plan.sourceRoot, path.resolve('C:/legacy/projects'));
  assert.equal(plan.destinationRoot, path.resolve('C:/userdata/Ataraxia/projects'));
});

test('rejects nested roots and untrustworthy project inventory before producing a plan', () => {
  const project = { name: 'Alpha', isDirectory: true, isSymbolicLink: false, fileCount: 1, byteLength: 1, sha256: 'a'.repeat(64) };
  assert.throws(() => createLegacyProjectMigrationPlan({ sourceRoot: 'C:/data', destinationRoot: 'C:/data/new', sourceProjects: [project], destinationProjects: [] }), /disjoint/u);
  assert.throws(() => createLegacyProjectMigrationPlan({ sourceRoot: 'C:/legacy', destinationRoot: 'C:/target', sourceProjects: [{ ...project, sha256: 'not-a-hash' }], destinationProjects: [] }), /inventory/u);
});
