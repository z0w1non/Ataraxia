import path from 'node:path';
import { createLegacyProjectMigrationPlan } from '../domain/legacy-project-migration.js';

const LEGACY_PROJECT_APPLY_TIMEOUT_MS = 20 * 60_000;

export function createLegacyProjectMigrationPlanUseCase({ scanProjects }) {
  if (typeof scanProjects !== 'function') throw new TypeError('Legacy migration planning requires a project scanner.');
  return (request) => buildLegacyMigrationPlan(scanProjects, request);
}

async function buildLegacyMigrationPlan(scanProjects, { sourceRoot, destinationRoot }) {
  if (typeof sourceRoot !== 'string' || !path.isAbsolute(sourceRoot)
      || typeof destinationRoot !== 'string' || !path.isAbsolute(destinationRoot)) {
    throw new TypeError('Legacy migration requires explicit absolute source and destination project roots.');
  }
  createLegacyProjectMigrationPlan({ sourceRoot, destinationRoot, sourceProjects: [], destinationProjects: [] });
  const [sourceProjects, destinationProjects] = await Promise.all([
    scanProjects(sourceRoot), scanProjects(destinationRoot, { allowMissing: true }),
  ]);
  return createLegacyProjectMigrationPlan({ sourceRoot, destinationRoot, sourceProjects, destinationProjects });
}

export function createLegacyProjectMigrationApplyUseCase({ scanProjects, copyProject }) {
  if (typeof scanProjects !== 'function' || typeof copyProject !== 'function') {
    throw new TypeError('Legacy migration apply requires a scanner and a copy adapter.');
  }
  return async function applyLegacyProjects({ sourceRoot, destinationRoot, expectedPlanSha256 }) {
    if (typeof expectedPlanSha256 !== 'string' || !/^[0-9a-f]{64}$/u.test(expectedPlanSha256)) {
      throw new TypeError('Legacy migration apply requires the reviewed plan SHA-256.');
    }
    const plan = await buildLegacyMigrationPlan(scanProjects, { sourceRoot, destinationRoot });
    if (plan.planSha256 !== expectedPlanSha256) {
      throw Object.assign(new Error('Legacy migration plan changed after review; create and review a new plan.'), {
        code: 'MIGRATION_PLAN_STALE', actualPlanSha256: plan.planSha256,
      });
    }
    const signal = AbortSignal.timeout(LEGACY_PROJECT_APPLY_TIMEOUT_MS);
    const copiedProjectNames = [];
    for (const project of plan.projects.filter(({ disposition }) => disposition === 'copy_candidate')) {
      signal.throwIfAborted();
      await copyProject({ sourceRoot: plan.sourceRoot, destinationRoot: plan.destinationRoot, project, signal });
      copiedProjectNames.push(project.name);
    }
    return { mode: 'applied', planSha256: plan.planSha256, copiedProjectNames,
      conflictCount: plan.conflictCount, excludedCount: plan.excludedCount,
      sourcePreserved: true };
  };
}
