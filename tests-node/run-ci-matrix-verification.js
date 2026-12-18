import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { assessCiMatrixReports, parseCiLaneEvidence } from './support/ci-lane-status.js';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('GitHub Actions identity is required.');
const directory = 'ci-lane-reports';
const files = (await readdir(directory)).filter((name) => /^ci-lanes-.*\.json$/u.test(name));
const evidence = await Promise.all(files.map(async (name) => ({ name, text: await readFile(path.join(directory, name), 'utf8') })));
const { reports, errors } = parseCiLaneEvidence(evidence);
const result = assessCiMatrixReports(reports, { commit: process.env.GITHUB_SHA,
  runId: process.env.GITHUB_RUN_ID, runAttempt: process.env.GITHUB_RUN_ATTEMPT });
result.errors.unshift(...errors);
result.complete = result.complete && errors.length === 0;
console.log(JSON.stringify(result));
if (!result.complete) process.exitCode = 1;
