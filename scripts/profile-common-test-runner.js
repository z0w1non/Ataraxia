import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createSmokeChildRunner } from '../tests-node/smoke-child-runner.js';
import { buildNodeTestArguments, splitNodeTestBatches } from '../tests-node/node-test-suite-selection.js';
import { createNodeTestExecutionEnvironment, resolveNodeTestSuiteTimeout } from '../tests-node/node-test-execution-partitions.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { validateCommonProfileCorpus } from '../tests-node/test-infrastructure/common-profile-corpus.js';
import { summarizeTapExecution } from '../tests-node/tap-failure-summary.js';

const root = process.cwd();
const file = process.env.ATARAXIA_PROFILE_CORPUS_FILE;
const expected = process.env.ATARAXIA_PROFILE_CORPUS_SHA256;
if (!file || !/^[a-f0-9]{64}$/u.test(expected ?? '')) throw new Error('共通コーパスの指定がありません。');
const bytes = await readFile(file);
if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('共通コーパスの指紋が一致しません。');
const manifest = JSON.parse(bytes.toString('utf8'));
if (!validateCommonProfileCorpus(manifest)) throw new Error('共通コーパスの定義が不正です。');
const batches = splitNodeTestBatches([{ files: manifest.tests }], { executable: process.execPath });
const timeout = resolveNodeTestSuiteTimeout({ suiteIds: ['all'], fileCount: manifest.tests.length,
  sandboxGuest: process.env.ATARAXIA_GUI_SANDBOX_GUEST === '1' });
const runChild = createSmokeChildRunner();
const data = createTestUserDataEnvironment(root);
let unconfirmed = false, exit = 0, executed = 0, timedOut = false, truncated = false, size = 0;
const stdout = [];
const started = performance.now();
try {
  for (const batch of batches) {
    const args = buildNodeTestArguments(batch.files);
    args.splice(1, 0, '--test-concurrency=1');
    const result = await runChild(process.execPath, args, { cwd: root, label: 'Common test corpus',
      timeoutMs: Math.max(1, timeout - Math.round(performance.now() - started)),
      env: createNodeTestExecutionEnvironment(data.env, 'regular'), stdio: ['ignore', 'pipe', 'pipe'],
      onSpawn(child) {
        child.stdout.on('data', (chunk) => {
          size += chunk.length;
          if (size <= 16 * 1024 * 1024) stdout.push(chunk); else truncated = true;
        });
        child.stderr.resume();
      } });
    executed++;
    exit = result.code;
    timedOut = result.timedOut;
    if (exit !== 0) break;
  }
} catch (error) {
  unconfirmed = error.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED';
  throw error;
} finally {
  if (!unconfirmed) data.cleanup();
}
const totals = summarizeTapExecution(Buffer.concat(stdout).toString('utf8'),
  { plannedBatches: batches.length, executedBatches: executed, exitCode: exit });
if (!totals || truncated || timedOut || exit !== 0 || totals.fail !== 0 || totals.pass < 1) {
  throw new Error('共通コーパスの検証に失敗しました。');
}
process.stdout.write('NODE_SUITE_RESULT:' + JSON.stringify({ suite_id: 'common:regular',
  test_file_count: manifest.tests.length, planned_batches: batches.length, executed_batches: executed,
  ...totals, exit_code: exit, timed_out: timedOut, output_truncated: truncated,
  profile_corpus_sha256: manifest.sha256 }) + '\n');
