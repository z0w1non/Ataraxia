import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCiLaneStatus } from './support/ci-lane-status.js';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('CI lane reporting requires GitHub Actions.');
const run = process.env.GITHUB_RUN_ID;
const attempt = process.env.GITHUB_RUN_ATTEMPT;
if (!/^\d+$/u.test(run ?? '') || !/^\d+$/u.test(attempt ?? '')) throw new Error('CI run identity is required.');
if (process.env.CI_LANE_JOB !== 'legacy' && !/^\d+\.x$/u.test(process.env.CI_MATRIX_NODE ?? '')) {
  throw new Error('CI matrix Node version is required.');
}
const report = buildCiLaneStatus({ os: process.env.RUNNER_OS, nodeVersion: process.env.CI_MATRIX_NODE,
  runtimeVersion: process.versions.node, commit: process.env.GITHUB_SHA,
  runId: run, runAttempt: attempt,
  job: process.env.CI_LANE_JOB ?? 'matrix', steps: JSON.parse(process.env.CI_LANE_STEPS ?? '{}') });
const directory = fileURLToPath(new URL('./evidence/', import.meta.url));
await mkdir(directory, { recursive: true });
const file = path.join(directory, `ci-lanes-${run}-${attempt}-${report.os}-${report.job}-${report.node_version ?? 'legacy'}.json`);
await writeFile(file, `${JSON.stringify(report, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({ complete: report.complete, identity_complete: report.identity_complete, job: report.job, os: report.os,
  unsuccessful: report.lanes.filter(({ status }) => status !== 'success').map(({ id, status }) => ({ id, status })) }));
if (!report.complete) process.exitCode = 1;
