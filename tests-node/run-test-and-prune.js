import { randomUUID } from 'node:crypto';
import { lstat, mkdir, rmdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const TEST_SUITE_TIMEOUT_MS = 60_000;
const EVIDENCE_PRUNE_TIMEOUT_MS = 30_000;
const runChild = createSmokeChildRunner();

await mkdir(evidenceDirectory, { recursive: true });
const evidenceRootInfo = await lstat(evidenceDirectory);
if (!evidenceRootInfo.isDirectory() || evidenceRootInfo.isSymbolicLink()) throw new TypeError('Evidence root must be a real directory.');

function run(executable, args) {
  return runChild(executable, args, { cwd: repositoryRoot, label: path.basename(args[0] ?? executable),
    timeoutMs: EVIDENCE_PRUNE_TIMEOUT_MS }).then((result) => result.code).catch((error) => {
    process.stderr.write(`Could not complete ${path.basename(executable)}: ${error.message}\n`);
    return 1;
  });
}

const startedAt = new Date();
const evidenceId = `${startedAt.toISOString().replaceAll(':', '-')}-${randomUUID()}`;
const evidencePath = path.join(evidenceDirectory, `node-test-${evidenceId}.txt`);
const outputLimit = 16 * 1024 * 1024;
const stdoutChunks = [];
const stderrChunks = [];
let capturedBytes = 0;
let outputTruncated = false;
let testExitCode = 1;
let testSignal = null;
let spawnErrorCode = null;
let testTimedOut = false;

function capture(stream, chunks, destination) {
  stream.on('data', (chunk) => {
    destination.write(chunk);
    const remaining = outputLimit - capturedBytes;
    if (remaining > 0) {
      const captured = chunk.subarray(0, remaining);
      chunks.push(captured);
      capturedBytes += captured.length;
    }
    if (chunk.length > remaining) outputTruncated = true;
  });
}

try {
  const result = await runChild(process.execPath, ['--test', 'tests-node/**/*.test.js'], {
    cwd: repositoryRoot, label: 'Node.js test suite', timeoutMs: TEST_SUITE_TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'pipe'], onSpawn(child) {
      capture(child.stdout, stdoutChunks, process.stdout);
      capture(child.stderr, stderrChunks, process.stderr);
    },
  });
  testExitCode = result.code;
  testSignal = result.signal;
  testTimedOut = result.timedOut;
  if (testTimedOut) process.stderr.write(`Node.js test suite timed out after ${TEST_SUITE_TIMEOUT_MS} ms; its process tree was stopped.\n`);
} catch (error) {
  spawnErrorCode = typeof error?.code === 'string' ? error.code : 'SPAWN_FAILED';
  process.stderr.write(`Could not start Node.js test suite (${spawnErrorCode}).\n`);
}

const stdout = Buffer.concat(stdoutChunks);
const stderr = Buffer.concat(stderrChunks);
const metadata = Buffer.from(`\n# Ataraxia test evidence\n# started_at: ${startedAt.toISOString()}\n# node: ${process.version}\n# exit_code: ${testExitCode}\n# timed_out: ${testTimedOut}\n# signal: ${testSignal ?? 'none'}\n# spawn_error: ${spawnErrorCode ?? 'none'}\n# output_truncated: ${outputTruncated}\n# stderr_bytes: ${stderr.length}\n`, 'utf8');
let evidenceExitCode = 0;
try {
  await writeFile(evidencePath, Buffer.concat([stdout, metadata, stderr]), { flag: 'wx' });
} catch (error) {
  evidenceExitCode = 1;
  process.stderr.write(`Could not persist Node.js test evidence (${typeof error?.code === 'string' ? error.code : 'WRITE_FAILED'}).\n`);
}
const pruneArgs = [path.join(repositoryRoot, 'tests-node', 'prune-evidence.js'), '--apply'];
const pruneExitCode = await run(process.execPath, pruneArgs);
if (pruneExitCode !== 0) process.stderr.write(`Evidence pruning failed with exit code ${pruneExitCode}.\n`);
if (process.env.ATARAXIA_KEEP_TEST_EVIDENCE !== '1') {
  try { await rmdir(evidenceDirectory); }
  catch (error) { if (error?.code !== 'ENOTEMPTY' && error?.code !== 'ENOENT') throw error; }
}
process.exitCode = testExitCode !== 0 ? testExitCode : evidenceExitCode !== 0 ? evidenceExitCode : pruneExitCode;
