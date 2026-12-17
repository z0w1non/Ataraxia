import path from 'node:path';
import { createLegacyProjectMigrationApplyUseCase, createLegacyProjectMigrationPlanUseCase } from '../src/application/legacy-project-migration.js';
import { copyLegacyProject, recoverIncompleteLegacyProject } from '../src/platform/legacy-project-copy.js';
import { scanLegacyProjects } from '../src/platform/legacy-project-scanner.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';

function readArguments(args) {
  const values = new Map();
  let apply = false;
  let recoverIncomplete = false;
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (key === '--apply') {
      if (apply) throw new TypeError('Duplicate --apply flag.');
      apply = true;
      continue;
    }
    if (key === '--recover-incomplete') {
      if (recoverIncomplete) throw new TypeError('Duplicate --recover-incomplete flag.');
      recoverIncomplete = true;
      continue;
    }
    if (!['--source-projects', '--destination-projects', '--expected-plan-sha256',
      '--project-name', '--expected-owner-token'].includes(key)
        || values.has(key) || !args[index + 1]
        || args[index + 1].startsWith('--')) throw new TypeError('Usage: --source-projects <absolute-path> --destination-projects <absolute-path>');
    values.set(key, args[index + 1]);
    index += 1;
  }
  const source = values.get('--source-projects');
  const destination = values.get('--destination-projects');
  const projectName = values.get('--project-name');
  const expectedOwnerToken = values.get('--expected-owner-token');
  const expectedPlanSha256 = values.get('--expected-plan-sha256');
  if (recoverIncomplete) {
    if (apply || source || !destination || !projectName || !expectedOwnerToken || expectedPlanSha256) {
      throw new TypeError('--recover-incomplete requires only --destination-projects, --project-name, and --expected-owner-token.');
    }
    if (!path.isAbsolute(destination)) throw new TypeError('Destination project root must be an absolute path.');
    return { recoverIncomplete, destination, projectName, expectedOwnerToken };
  }
  if (!source || !destination || !path.isAbsolute(source) || !path.isAbsolute(destination)) {
    throw new TypeError('Both project roots must be supplied as absolute paths.');
  }
  if (apply !== Boolean(expectedPlanSha256) || projectName || expectedOwnerToken) {
    throw new TypeError('--apply and --expected-plan-sha256 must be supplied together.');
  }
  return { source, destination, apply, expectedPlanSha256, recoverIncomplete };
}

try {
  const { source, destination, apply, expectedPlanSha256, recoverIncomplete, projectName, expectedOwnerToken } =
    readArguments(process.argv.slice(2));
  if (recoverIncomplete) {
    const result = await recoverIncompleteLegacyProject({ destinationRoot: destination, projectName, expectedOwnerToken });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else if (apply) {
    const result = await createLegacyProjectMigrationApplyUseCase({ scanProjects: scanLegacyProjects,
      copyProject: copyLegacyProject, pathApi: path, hashText: hashUtf8Sha256 })({ sourceRoot: source, destinationRoot: destination, expectedPlanSha256 });
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } else {
    const plan = await createLegacyProjectMigrationPlanUseCase({ scanProjects: scanLegacyProjects, pathApi: path, hashText: hashUtf8Sha256 })(
      { sourceRoot: source, destinationRoot: destination });
    process.stdout.write(`${JSON.stringify({ mode: 'dry-run', ...plan }, null, 2)}\n`);
  }
} catch (error) {
  process.stderr.write(`${error.message}${error.actualPlanSha256 ? ` Current plan SHA-256: ${error.actualPlanSha256}` : ''}\n`);
  if (error.code === 'MIGRATION_APPLY_INCOMPLETE') {
    process.stderr.write(`MIGRATION_APPLY_INCOMPLETE:${JSON.stringify({
      planSha256: error.planSha256, copiedProjectNames: error.copiedProjectNames,
      failedProjectName: error.failedProjectName, cleanupMayBeRequired: true,
    })}\n`);
  }
  process.exitCode = 1;
}
