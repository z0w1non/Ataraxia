import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ownerId = randomUUID().replaceAll('-', '');
const temporaryRoot = await realpath(os.tmpdir());
const ownedRoot = path.join(temporaryRoot, `ataraxia-node-cli-${ownerId}`);
const ownerMarkerPath = path.join(ownedRoot, '.ataraxia-node-cli-owner');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const evidencePath = path.join(evidenceDirectory,
  `node-cli-smoke-${new Date().toISOString().replaceAll(':', '-')}-${ownerId}.json`);
const entryPath = path.join(repositoryRoot, 'scripts', 'ataraxia-cli.js');
const runChild = createSmokeChildRunner({ spawnProcess: spawn });
const results = {};
let failure;
let cleanupComplete = false;
let commandCount = 0;
const activeChildren = new Set();

function captureBounded(stream, maximumBytes = 64 * 1024) {
  let value = '';
  let bytes = 0;
  let truncated = false;
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const remaining = maximumBytes - bytes;
    if (remaining > 0) {
      const portion = Buffer.from(chunk, 'utf8').subarray(0, remaining);
      value += portion.toString('utf8');
      bytes += portion.length;
    }
    if (Buffer.byteLength(chunk, 'utf8') > remaining) truncated = true;
  });
  return { get value() { return value; }, get truncated() { return truncated; } };
}

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    const info = await lstat(target);
    if (info.isSymbolicLink()) throw new Error('Node CLI smoke cleanup refused a reparse entry.');
    if (info.isDirectory()) await assertNoReparseEntries(target);
  }
}

async function runCli(args, label, argumentsEnvironment) {
  let stdout;
  let stderr;
  const result = await runChild(process.execPath, [entryPath, ...args], {
    cwd: repositoryRoot, env: argumentsEnvironment, label, timeoutMs: 10_000, stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(child) {
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      stdout = captureBounded(child.stdout);
      stderr = captureBounded(child.stderr);
    },
  });
  commandCount += 1;
  assert.equal(result.timedOut, false, `${label} must complete within its measured deadline.`);
  assert.equal(result.code, 0, `${label} process must exit successfully: ${stderr?.value ?? ''}`);
  assert.equal(stdout?.truncated, false, `${label} output must remain within the capture bound.`);
  const lines = stdout.value.trim().split(/\r?\n/u);
  assert.equal(lines.length, 1, `${label} must emit exactly one JSON result line.`);
  return { value: JSON.parse(lines[0]), elapsedMs: result.elapsedMs };
}

try {
  await mkdir(ownedRoot, { recursive: false });
  await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  const homeDirectory = path.join(ownedRoot, 'home');
  const localAppData = path.join(ownedRoot, 'local-app-data');
  const xdgConfigHome = path.join(ownedRoot, 'xdg-config');
  for (const directory of [homeDirectory, localAppData, xdgConfigHome]) await mkdir(directory, { recursive: false });
  const configPath = path.join(ownedRoot, 'config.json');
  const config = JSON.parse(await readFile(path.join(repositoryRoot, 'config.json'), 'utf8'));
  config.project_name = `CliSmoke${ownerId.slice(0, 10)}`;
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  const environment = { ...process.env, HOME: homeDirectory, USERPROFILE: homeDirectory, APPDATA: localAppData, LOCALAPPDATA: localAppData,
    XDG_CONFIG_HOME: xdgConfigHome };
  const projectName = config.project_name;
  const created = await runCli(['new', `CLI process smoke ${ownerId.slice(0, 8)}`,
    '--project', projectName, '--config', configPath], 'Node CLI new', environment);
  assert.equal(created.value.project, projectName);
  assert.equal(created.value.title, `CLI process smoke ${ownerId.slice(0, 8)}`);
  assert.match(created.value.session_id, /^session-/u);
  const userDataRoot = process.platform === 'win32' ? path.join(localAppData, 'Ataraxia')
    : process.platform === 'darwin' ? path.join(homeDirectory, 'Library', 'Application Support', 'Ataraxia')
      : path.join(xdgConfigHome, 'Ataraxia');
  const sessionDirectory = path.join(userDataRoot, 'projects', projectName, 'sessions', created.value.session_id);
  const metadata = JSON.parse(await readFile(path.join(sessionDirectory, 'session.json'), 'utf8'));
  const task = JSON.parse(await readFile(path.join(sessionDirectory, metadata.task_file), 'utf8'));
  assert.equal(metadata.id, created.value.session_id);
  assert.equal(metadata.title, created.value.title);
  assert.equal(task.working_directory, 'workspace');
  assert.equal((await lstat(path.join(sessionDirectory, 'workspace'))).isDirectory(), true);
  const history = await runCli(['history', created.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI history', environment);
  assert.equal(history.value.project, projectName);
  assert.equal(history.value.session_id, created.value.session_id);
  assert.deepEqual(history.value.conversation.entries, []);
  const exported = await runCli(['export', created.value.session_id, 'json', '--project', projectName,
    '--config', configPath], 'Node CLI export', environment);
  assert.equal(exported.value.format, 'json');
  assert.equal(JSON.parse(exported.value.content).conversation.entries.length, 0);
  const importPath = path.join(ownedRoot, 'import.json');
  await writeFile(importPath, JSON.stringify({ artifact_type: 'conversation', entries: [
    { kind: 'user_query', id: 'synthetic-request', body: 'Synthetic CLI import request' },
    { kind: 'assistant_report', id: 'synthetic-report', body: 'Synthetic CLI import response' },
  ] }), { encoding: 'utf8', flag: 'wx' });
  const imported = await runCli(['import', importPath, '--project', projectName, '--config', configPath],
    'Node CLI import', environment);
  assert.equal(imported.value.status, 'imported');
  assert.equal(imported.value.message_count, 2);
  const importedHistory = await runCli(['history', imported.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI imported history', environment);
  assert.deepEqual(importedHistory.value.conversation.entries.map(({ kind, body }) => ({ kind, body })), [
    { kind: 'user_query', body: 'Synthetic CLI import request' },
    { kind: 'assistant_report', body: 'Synthetic CLI import response' },
  ]);
  const startupLog = await readFile(path.join(userDataRoot, 'logs', 'ataraxia-startup.jsonl'), 'utf8');
  assert.match(startupLog, /"event":"node-cli-started"/u);
  assert.match(startupLog, /"event":"node-cli-history-read"/u);
  assert.match(startupLog, /"event":"node-cli-conversation-exported"/u);
  assert.match(startupLog, /"event":"node-cli-conversation-imported"/u);
  assert.equal(activeChildren.size, 0);
  await assertNoReparseEntries(ownedRoot);
  results.projectCreated = true;
  results.sessionPersisted = true;
  results.historyReadBack = true;
  results.conversationExported = true;
  results.conversationImported = true;
  results.importedHistoryReadBack = true;
  results.startupAndCommandLogsWritten = true;
  results.newElapsedMs = created.elapsedMs;
  results.historyElapsedMs = history.elapsedMs;
  results.exportElapsedMs = exported.elapsedMs;
  results.importElapsedMs = imported.elapsedMs;
  results.importedHistoryElapsedMs = importedHistory.elapsedMs;
} catch (error) {
  failure = error;
} finally {
  try {
    let ownedRootInfo;
    try { ownedRootInfo = await lstat(ownedRoot); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
    if (ownedRootInfo) {
      const actualTemporaryRoot = await realpath(temporaryRoot);
      const actualOwnedRoot = await realpath(ownedRoot);
      const relative = path.relative(actualTemporaryRoot, actualOwnedRoot);
      const ownerInfo = await lstat(ownerMarkerPath);
      if (!ownedRootInfo.isDirectory() || ownedRootInfo.isSymbolicLink()
          || path.dirname(actualOwnedRoot) !== actualTemporaryRoot || path.isAbsolute(relative)
          || relative.startsWith(`..${path.sep}`) || !ownerInfo.isFile() || ownerInfo.isSymbolicLink()
          || await readFile(ownerMarkerPath, 'utf8') !== ownerId || activeChildren.size !== 0) {
        throw new Error('Node CLI smoke cleanup could not prove ownership, containment, or process exit.');
      }
      await assertNoReparseEntries(actualOwnedRoot);
      await rm(actualOwnedRoot, { recursive: true, force: false });
    }
    cleanupComplete = true;
  } catch (error) {
    failure = new AggregateError([failure, error].filter(Boolean), 'Node CLI smoke cleanup failed.');
  }
}

const evidence = { result: failure ? 'fail' : 'pass', generated_at: new Date().toISOString(),
  platform: process.platform, architecture: process.arch, node: process.versions.node,
  command_count: commandCount, ...results, cleanup_complete: cleanupComplete,
  failure_code: failure?.code ?? (failure ? failure.name : null) };
await mkdir(evidenceDirectory, { recursive: true });
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({ ...evidence, evidence: evidencePath }));
if (failure) {
  console.error(`Node CLI process smoke failed${failure?.code ? ` (${failure.code})` : ''}.`);
  process.exitCode = 1;
}

