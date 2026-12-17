import { createLegacyProjectMigrationPlan } from '../domain/legacy-project-migration.js';

const LEGACY_PROJECT_APPLY_TIMEOUT_MS = 20 * 60_000;

export function createLegacyProjectMigrationPlanUseCase({ scanProjects, pathApi, hashText }) {
  if (typeof scanProjects !== 'function') throw new TypeError('Legacy migration planning requires a project scanner.');
  if (!pathApi || typeof pathApi.isAbsolute !== 'function') throw new TypeError('Legacy migration planning requires a path adapter.');
  if (typeof hashText !== 'function') throw new TypeError('Legacy migration planning requires a SHA-256 port.');
  return (request) => buildLegacyMigrationPlan(scanProjects, pathApi, hashText, request);
}

async function buildLegacyMigrationPlan(scanProjects, pathApi, hashText, { sourceRoot, destinationRoot }) {
  if (typeof sourceRoot !== 'string' || !pathApi.isAbsolute(sourceRoot)
      || typeof destinationRoot !== 'string' || !pathApi.isAbsolute(destinationRoot)) {
    throw new TypeError('Legacy migration requires explicit absolute source and destination project roots.');
  }
  createLegacyProjectMigrationPlan({ sourceRoot, destinationRoot, sourceProjects: [], destinationProjects: [], pathApi, hashText });
  const [sourceProjects, destinationProjects] = await Promise.all([
    scanProjects(sourceRoot), scanProjects(destinationRoot, { allowMissing: true }),
  ]);
  return createLegacyProjectMigrationPlan({ sourceRoot, destinationRoot, sourceProjects, destinationProjects, pathApi, hashText });
}

export function createLegacyProjectMigrationApplyUseCase({ scanProjects, copyProject, pathApi, hashText }) {
  if (typeof scanProjects !== 'function' || typeof copyProject !== 'function') {
    throw new TypeError('Legacy migration apply requires a scanner and a copy adapter.');
  }
  if (!pathApi || typeof pathApi.isAbsolute !== 'function') throw new TypeError('Legacy migration apply requires a path adapter.');
  if (typeof hashText !== 'function') throw new TypeError('Legacy migration apply requires a SHA-256 port.');
  return async function applyLegacyProjects({ sourceRoot, destinationRoot, expectedPlanSha256 }) {
    if (typeof expectedPlanSha256 !== 'string' || !/^[0-9a-f]{64}$/u.test(expectedPlanSha256)) {
      throw new TypeError('Legacy migration apply requires the reviewed plan SHA-256.');
    }
    const plan = await buildLegacyMigrationPlan(scanProjects, pathApi, hashText, { sourceRoot, destinationRoot });
    if (plan.planSha256 !== expectedPlanSha256) {
      throw Object.assign(new Error('Legacy migration plan changed after review; create and review a new plan.'), {
        code: 'MIGRATION_PLAN_STALE', actualPlanSha256: plan.planSha256,
      });
    }
    const signal = AbortSignal.timeout(LEGACY_PROJECT_APPLY_TIMEOUT_MS);
    const copiedProjectNames = [];
    for (const project of plan.projects.filter(({ disposition }) => disposition === 'copy_candidate')) {
      try {
        signal.throwIfAborted();
        await copyProject({ sourceRoot: plan.sourceRoot, destinationRoot: plan.destinationRoot, project, signal });
      } catch (cause) {
        throw Object.assign(new Error('Legacy migration stopped before all projects were copied. Review the destination and create a new plan.', { cause }), {
          code: 'MIGRATION_APPLY_INCOMPLETE', copiedProjectNames: [...copiedProjectNames],
          failedProjectName: project.name, planSha256: plan.planSha256,
        });
      }
      copiedProjectNames.push(project.name);
    }
    return { mode: 'applied', planSha256: plan.planSha256, copiedProjectNames,
      conflictCount: plan.conflictCount, excludedCount: plan.excludedCount,
      sourcePreserved: true };
  };
}
