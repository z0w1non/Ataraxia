import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const logs = [];
const fixtureServerSource = `const {spawn}=require('node:child_process');
const http=require('node:http');
const descendant=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});
const server=http.createServer((req,res)=>{
  if(req.url==='/api/v1/process-tree'){
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({descendant_pid:descendant.pid}));return;
  }
  if(req.url!=='/api/v1/model'){res.writeHead(404).end();return}
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({result:'synthetic-smoke-model'}));
});
server.listen(Number(process.argv[1]),'127.0.0.1')`;
const probe = createHttpServer();
let child;
let portNumber;
let started = false;
let stopped = false;
let readinessResponse = false;
let descendantPid;
let descendantStarted = false;
let descendantStopped = false;
let listenerClosed = false;
const requests = [];
let failure;

async function fetchLoopback(...args) {
  try {
    const response = await fetch(...args);
    requests.push({ status: response.status });
    return response;
  } catch (error) {
    requests.push({ error_code: error?.cause?.code ?? error?.code ?? 'FETCH_FAILED' });
    throw error;
  }
}

function isProcessRunning(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error?.code === 'ESRCH') return false; return true; }
}

async function waitForProcessState(pid, running, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (isProcessRunning(pid) === running) return true;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  return isProcessRunning(pid) === running;
}

try {
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const address = probe.address();
  assert.equal(address.address, '127.0.0.1');
  portNumber = address.port;
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));

  const processPort = createKoboldCppProcessPort({ fetchImpl: fetchLoopback });
  const application = createKoboldCppProcessApplication({
    getInstallation: async () => ({ executablePath: process.execPath }),
    getSettings: async () => ({ server: { port: portNumber }, paths: { model_file: 'synthetic.gguf' },
      request_parameters: { context_size: 128 }, startup_parameters: [] }),
    getModelDirectory: async () => os.tmpdir(),
    startProcess: async (plan) => {
      assert.equal(plan.executablePath, process.execPath);
      assert.equal(plan.host, '127.0.0.1');
      child = await processPort.startProcess({ executablePath: process.execPath,
        args: ['-e', fixtureServerSource, String(portNumber)], cwd: repositoryRoot });
      return child;
    },
    waitUntilReady: (options) => processPort.waitUntilReady({ ...options, timeoutMs: 8_000 }),
    stopProcess: processPort.stopProcess,
    writeLog: async (entry) => logs.push(entry),
  });

  const start = await application.start();
  started = start.state === 'running' && start.pid === child?.pid && start.port === portNumber;
  assert.equal(started, true, 'application must report ready only after the child process responds');
  const response = await fetchLoopback(`http://127.0.0.1:${portNumber}/api/v1/model`, {
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
    signal: AbortSignal.timeout(2000),
  });
  const model = await response.json();
  readinessResponse = response.status === 200 && model.result === 'synthetic-smoke-model';
  assert.equal(readinessResponse, true);
  const processTreeResponse = await fetchLoopback(`http://127.0.0.1:${portNumber}/api/v1/process-tree`, {
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(2000),
  });
  const processTree = await processTreeResponse.json();
  descendantPid = processTreeResponse.status === 200 ? processTree.descendant_pid : undefined;
  assert.equal(Number.isSafeInteger(descendantPid) && descendantPid > 0, true, 'fixture child must report its descendant PID');
  descendantStarted = await waitForProcessState(descendantPid, true);
  assert.equal(descendantStarted, true, 'fixture descendant must be running before the application stops its process tree');
  await application.stop();
  stopped = child.raw.exitCode !== null || child.raw.signalCode !== null;
  assert.equal(stopped, true, 'stop must wait until the direct child exits');
  descendantStopped = await waitForProcessState(descendantPid, false);
  assert.equal(descendantStopped, true, 'stop must terminate the descendant in the same process tree');
  try {
    await fetchLoopback(`http://127.0.0.1:${portNumber}/api/v1/model`, { signal: AbortSignal.timeout(1000) });
  } catch { listenerClosed = true; }
  assert.equal(listenerClosed, true, 'stopping the process must close its loopback listener');
  assert.ok(requests.some((entry) => entry.status === 200), 'readiness endpoint must return HTTP 200');
  assert.equal(requests.at(-1).error_code, 'ECONNREFUSED', 'the stopped child must refuse new loopback connections');
  assert.deepEqual(logs.map(({ event }) => event), ['koboldcpp-ready', 'koboldcpp-exit', 'koboldcpp-stopped']);
} catch (error) {
  failure = error;
} finally {
  if (probe.listening) await new Promise((resolve) => probe.close(() => resolve()));
  if (child && child.raw.exitCode === null && child.raw.signalCode === null) {
    try { await createKoboldCppProcessPort().stopProcess(child); } catch (error) { failure ??= error; }
    if (child.raw.exitCode === null && child.raw.signalCode === null) {
      child.raw.kill('SIGKILL');
      await Promise.race([new Promise((resolve) => child.raw.once('exit', resolve)), new Promise((resolve) => setTimeout(resolve, 2000))]);
    }
  }
  if (Number.isSafeInteger(descendantPid) && isProcessRunning(descendantPid)) {
    try { process.kill(descendantPid, 'SIGKILL'); } catch {}
    await waitForProcessState(descendantPid, false, 2000);
  }
}

const evidence = {
  result: failure ? 'fail' : 'pass',
  smoke_id: randomUUID(),
  runtime: process.version,
  host: '127.0.0.1',
  port: portNumber ?? null,
  child_pid: child?.pid ?? null,
  child_exit_code: child?.raw.exitCode ?? null,
  child_signal: child?.raw.signalCode ?? null,
  child_descendant_pid: descendantPid ?? null,
  child_descendant_started: descendantStarted,
  child_descendant_stopped: descendantStopped,
  application_reported_ready: started,
  readiness_endpoint_verified: readinessResponse,
  child_loopback_bind_verified: started && readinessResponse,
  loopback_requests: requests,
  application_stopped_child: stopped,
  listener_closed_after_stop: listenerClosed,
  lifecycle_events: logs.map(({ event }) => event),
  failure: failure ? { name: failure.name ?? 'Error', code: typeof failure.code === 'string' ? failure.code : null } : null,
};
const evidencePath = path.join(evidenceDirectory, `koboldcpp-process-smoke-${evidence.smoke_id}.json`);
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify(evidence));
if (failure) process.exitCode = 1;
