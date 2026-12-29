import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isRunningProcess } from './support/process-running.js';
import { waitForChildOutputMarker } from './support/wait-for-child-output.js';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { createRoleExecutionApplication } from '../src/application/role-execution-application.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createLocalModelTokenCountAdapter } from '../src/platform/local-model-token-count-adapter.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { waitForClose } from '../src/platform/process-tree-termination.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const logs = [];
const fixtureServerSource = `const {spawn}=require('node:child_process');
const http=require('node:http');
const descendant=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore'});
const completionRequests=[];
const server=http.createServer(async(req,res)=>{
  if(req.url==='/api/v1/process-tree'){
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({descendant_pid:descendant.pid}));return;
  }
  if(req.url==='/api/v1/requests'){
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(completionRequests));return;
  }
  if(req.url==='/api/extra/version'){
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({version:'1.0',llm:true}));return;
  }
  if(req.url==='/api/v1/model'){
    const result=process.argv[2]==='unready'?'':'synthetic-smoke-model';
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({result}));return;
  }
  if(req.method!=='POST'||!['/v1/chat/completions','/apply-template','/tokenize','/api/extra/tokencount'].includes(req.url)){res.writeHead(404).end();return}
  let raw='';
  for await(const chunk of req){raw+=chunk;if(raw.length>1048576){res.writeHead(413).end();return}}
  const body=JSON.parse(raw);
  if(req.url!=='/v1/chat/completions'){
    const result=req.url==='/apply-template'?{prompt:'<user>'+body.messages?.[0]?.content}
      :req.url==='/tokenize'?{tokens:[1,2,3]}:{value:4};
    if(req.url==='/tokenize' && (body.content!=='<user>synthetic' || !body.add_special || !body.parse_special)) {res.writeHead(400).end();return}
    res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify(result));return;
  }
  completionRequests.push({model:body.model,stream:body.stream,response_format:body.response_format?.type,
    authorization_header_present:Object.hasOwn(req.headers,'authorization'),message:body.messages?.find(item=>item.role==='user')?.content,stop:body.stop});
  if(body.stream){
    res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8'});
    res.write('data: '+JSON.stringify({choices:[{index:0,delta:{content:'合成'}}]})+'\\n\\n');
    res.write('data: '+JSON.stringify({choices:[{index:0,delta:{content:'応答'},finish_reason:'stop'}]})+'\\n\\n');
    res.end('data: [DONE]\\n\\n');return;
  }
  const user=JSON.parse(completionRequests.at(-1).message??'{}');
  const content=JSON.stringify({result:'synthetic-process:'+user.goal,role_text:'実KoboldCpp processが返しました。'});
  res.writeHead(200,{'content-type':'application/json; charset=utf-8'});
  res.end(JSON.stringify({choices:[{message:{content}}]}));
});
server.listen(Number(process.argv[1]),'127.0.0.1',()=>{
  if(process.argv[2]==='unready') process.stdout.write('Loading model synthetic-private-path.gguf\\nSYNTHETIC_LISTENER_READY\\n');
})`;
const probe = createHttpServer();
async function choosePort() {
  const server = createHttpServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') {
    throw new Error('Loopback port selection failed.');
  }
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}
let child;
let failureChild;
let portNumber;
let started = false;
let stopped = false;
let readinessResponse = false;
let completionResult;
let completionRequestVerified = false;
let failureDescendantPid;
let failureDescendantStopped = false;
let failureChildStopped = false;
let failureListenerClosed = false;
let startupFailureLogged = false;
let readinessTimeoutElapsedMs = null;
let descendantPid;
let descendantStarted = false;
let descendantStopped = false;
let listenerClosed = false;
const requests = [];
let failure;
let windowsLauncherResolved = false;
let startupOutputVerified = false;
let startupDiagnostics = null;
let startupChild;
let portConflictRecovered = false;
let wireContractsVerified = false;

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
  return isRunningProcess(pid);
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

  const processPort = createKoboldCppProcessPort({ fetchImpl: fetchLoopback,
    spawnImpl: createPlatformBackgroundSpawn({ platform: process.platform, reportChildPid: true,
      resolveWindowsLauncher: () => {
        const launcher = buildWindowsHiddenConsoleLauncher({
          outputPath: path.join(repositoryRoot, 'runtime', 'windows', 'hidden-console-launcher.exe'),
        });
        windowsLauncherResolved = true;
        return launcher;
      },
    }),
  });
  // 配布用の起動境界を通し、終了時の出力分類を確認する。
  startupChild = await processPort.startProcess({ executablePath: process.execPath,
    args: ['-e', "process.stderr.write('CUDA out of memory',()=>process.exit(7))"], cwd: repositoryRoot });
  await new Promise((resolve) => startupChild.onExit(resolve));
  await startupChild.waitForStartupOutput();
  startupDiagnostics = startupChild.getStartupDiagnostics();
  assert.deepEqual(startupDiagnostics, { reason: 'out_of_memory', exitCode: 7 });
  startupOutputVerified = true;
  const application = createKoboldCppProcessApplication({
    pathApi: path,
    getInstallation: async () => ({ executablePath: process.execPath }),
    getSettings: async () => ({ server: { port: portNumber }, paths: { model_file: 'synthetic.gguf' },
      request_parameters: { context_size: 128 }, startup_parameters: [] }),
    getModelDirectory: async () => os.tmpdir(),
    ensurePortAvailable: process.platform === 'win32' ? processPort.ensurePortAvailable : undefined,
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

  if (process.platform === 'win32') {
    await assert.rejects(application.start(), error => error.startupFailure?.reason === 'address_in_use');
    assert.equal(probe.listening, true, 'the occupied listener must remain untouched');
    assert.equal(child, undefined, 'no child may start while the port is occupied');
    assert.equal(logs.at(-1)?.startupFailure?.reason, 'address_in_use');
    logs.length = 0;
  }
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  const start = await application.start();
  portConflictRecovered = process.platform === 'win32' && start.state === 'running';
  assert.equal(windowsLauncherResolved, process.platform === 'win32', 'launch strategy must match the platform');
  started = start.state === 'running' && start.pid === child?.pid && start.port === portNumber;
  assert.equal(started, true, 'application must report ready only after the child process responds');
  if (process.platform === 'win32') {
    const inspectOwner = createKoboldCppPortOwnershipInspector();
    const listenerPid = await child.listenerPid;
    assert.equal(await inspectOwner({ port: portNumber, pid: listenerPid }), 'owned', 'the synthetic listener must match the child PID');
    assert.equal(await inspectOwner({ port: portNumber, pid: process.pid }), 'foreign', 'another PID must not own the listener');
  }
  const response = await fetchLoopback(`http://127.0.0.1:${portNumber}/api/v1/model`, {
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store',
    signal: AbortSignal.timeout(2000),
  });
  const model = await response.json();
  readinessResponse = response.status === 200 && model.result === 'synthetic-smoke-model';
  assert.equal(readinessResponse, true);
  const executeRole = createRoleExecutionApplication({
    resolveSystemPrompt: async () => 'Return a JSON object matching the provided schema.',
    sendCompletion: createCompletionHttpAdapter({ timeoutMs: 3000, maxResponseBytes: 65_536 }),
  });
  completionResult = await executeRole({
    role: { id: 'process_smoke', system_prompt: 'process_smoke', purpose: 'Verify a spawned local model process.',
      input_schema: { type: 'object', required: ['goal'], properties: { goal: { type: 'string' } }, additionalProperties: false },
      output_schema: { type: 'object', required: ['result', 'role_text'], properties: {
        result: { type: 'string', minLength: 1 }, role_text: { type: 'string', minLength: 1 },
      }, additionalProperties: false } },
    input: { goal: 'verify process completion' },
    config: { api_server: `http://127.0.0.1:${portNumber}`, generate_path: '/v1/chat/completions', protocol: 'koboldcpp',
      model_id: 'synthetic-process-model', override: { max_tokens: 96, temperature: 0.1 }, json_retry_limit: 0,
      user_output_language: 'Japanese' },
  });
  assert.deepEqual(completionResult, {
    result: 'synthetic-process:verify process completion', role_text: '実KoboldCpp processが返しました。',
  }, 'the Role Application must validate structured completion from the spawned loopback process');
  const completionRequestsResponse = await fetchLoopback(`http://127.0.0.1:${portNumber}/api/v1/requests`, {
    method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(2000),
  });
  const completionRequests = await completionRequestsResponse.json();
  completionRequestVerified = completionRequestsResponse.status === 200 && completionRequests.length === 1
    && completionRequests[0].model === 'synthetic-process-model' && completionRequests[0].stream === false
    && completionRequests[0].response_format === 'json_schema' && !completionRequests[0].authorization_header_present
    && typeof completionRequests[0].message === 'string'
    && JSON.parse(completionRequests[0].message).goal === 'verify process completion';
  assert.equal(completionRequestVerified, true, 'the spawned process must receive one schema-constrained, credential-free request');

  const apiServer = `http://127.0.0.1:${portNumber}`;
  const streamed = [];
  const streamResult = await createCompletionHttpAdapter({ timeoutMs: 3000 })({ api_server: apiServer,
    generate_path: '/v1/chat/completions', protocol: 'openai-chat-completions' },
  { messages: [{ role: 'user', content: 'synthetic' }], stream: true, stop: ['END'] },
  { onText: text => streamed.push(text) });
  assert.deepEqual(streamed, ['合成', '合成応答']);
  assert.equal(streamResult.choices[0].finish_reason, 'stop');
  assert.equal(streamResult.choices[0].message.content, '合成応答');
  const count = createLocalModelTokenCountAdapter({ timeoutMs: 3000 });
  const profile = { api_server: apiServer, protocol: 'openai-chat-completions', token_count_request_format: 'llama-cpp',
    token_count_path: '/tokenize', token_count_response_field: 'tokens' };
  assert.equal(await count(profile, [{ role: 'user', content: 'synthetic' }]), 3);
  assert.equal(await count({ api_server: apiServer, protocol: 'koboldcpp' }, 'synthetic'), 4);
  const observed = await (await fetchLoopback(`${apiServer}/api/v1/requests`, { signal: AbortSignal.timeout(2000) })).json();
  assert.deepEqual(observed.at(-1).stop, ['END']);
  wireContractsVerified = true;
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
  assert.deepEqual(logs[0].readinessProbes.map(({ route, statusCode, outcome }) => ({ route, statusCode, outcome })), [
    { route: '/api/extra/version', statusCode: 200, outcome: 'ready' },
    { route: '/api/v1/model', statusCode: 200, outcome: 'ready' },
  ]);
  assert.ok(logs[0].readinessProbes.every(({ elapsedMs }) => Number.isSafeInteger(elapsedMs) && elapsedMs >= 0));

  const failurePort = await choosePort();
  const timeoutLogs = [];
  let failureListenerReady;
  const timeoutApplication = createKoboldCppProcessApplication({
    pathApi: path,
    getInstallation: async () => ({ executablePath: process.execPath }),
    getSettings: async () => ({ server: { port: failurePort }, paths: { model_file: 'synthetic.gguf' },
      request_parameters: { context_size: 128 }, startup_parameters: [] }),
    getModelDirectory: async () => os.tmpdir(),
    startProcess: async () => {
      failureChild = await processPort.startProcess({ executablePath: process.execPath,
        args: ['-e', fixtureServerSource, String(failurePort), 'unready'], cwd: repositoryRoot });
      failureListenerReady = waitForChildOutputMarker(failureChild.raw, 'SYNTHETIC_LISTENER_READY', 3000)
        .then(() => null, (error) => error);
      return failureChild;
    },
    waitUntilReady: async (options) => {
      const listenerError = await failureListenerReady;
      if (listenerError) throw listenerError;
      const treeResponse = await fetchLoopback(`http://127.0.0.1:${failurePort}/api/v1/process-tree`, {
        method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(1000),
      });
      assert.ok(treeResponse.ok, 'the failure fixture must bind before its readiness failure is exercised');
      failureDescendantPid = (await treeResponse.json()).descendant_pid;
      assert.equal(Number.isSafeInteger(failureDescendantPid) && failureDescendantPid > 0, true);
      const readinessStartedAt = Date.now();
      try { await processPort.waitUntilReady({ ...options, timeoutMs: 1200 }); }
      finally { readinessTimeoutElapsedMs = Date.now() - readinessStartedAt; }
    },
    stopProcess: processPort.stopProcess,
    writeLog: async (entry) => timeoutLogs.push(entry),
  });
  const timeoutStartedAt = Date.now();
  await assert.rejects(timeoutApplication.start(), /See the application log/u,
    'an HTTP process without a loaded model must not report readiness');
  readinessTimeoutElapsedMs = Math.max(readinessTimeoutElapsedMs ?? 0, Date.now() - timeoutStartedAt);
  assert.equal(timeoutApplication.getStatus().state, 'stopped');
  failureChildStopped = failureChild.raw.exitCode !== null || failureChild.raw.signalCode !== null;
  assert.equal(failureChildStopped, true, 'the child must stop after readiness timeout');
  failureDescendantStopped = await waitForProcessState(failureDescendantPid, false);
  assert.equal(failureDescendantStopped, true, 'readiness timeout must stop the child process tree');
  startupFailureLogged = timeoutLogs.some(({ event }) => event === 'koboldcpp-start-failed');
  assert.equal(startupFailureLogged, true, 'readiness timeout must emit a sanitized startup failure event');
  const failureDiagnostic = timeoutLogs.find(({ event }) => event === 'koboldcpp-start-failed').startupFailure;
  assert.equal(failureDiagnostic.lastStage, 'model_loading', 'the last observed stage must cross the process boundary');
  assert.ok(failureDiagnostic.readinessProbes?.some(({ route, outcome }) =>
    route === '/api/v1/model' && outcome === 'invalid_response'), 'failed model readiness must retain the probe classification');
  assert.doesNotMatch(JSON.stringify(failureDiagnostic), /synthetic-private-path/u, 'diagnostics must not contain process output');
  assert.ok(readinessTimeoutElapsedMs >= 1000 && readinessTimeoutElapsedMs < 5000,
    'the readiness timeout must be measured and remain bounded');
  try {
    await fetchLoopback(`http://127.0.0.1:${failurePort}/api/v1/model`, { signal: AbortSignal.timeout(1000) });
  } catch { failureListenerClosed = true; }
  assert.equal(failureListenerClosed, true, 'failed startup must close its listener');
  assert.equal(requests.at(-1).error_code, 'ECONNREFUSED');
} catch (error) {
  failure = error;
} finally {
  if (probe.listening) await new Promise(resolve => probe.close(resolve));
  if (startupChild && startupChild.raw.exitCode === null && startupChild.raw.signalCode === null) {
    try { await createKoboldCppProcessPort().stopProcess(startupChild); } catch (error) { failure ??= error; }
  }
  if (probe.listening) await new Promise((resolve) => probe.close(() => resolve()));
  if (child && child.raw.exitCode === null && child.raw.signalCode === null) {
    try { await createKoboldCppProcessPort().stopProcess(child); } catch (error) { failure ??= error; }
    if (child.raw.exitCode === null && child.raw.signalCode === null) {
      child.raw.kill('SIGKILL');
      if (!await waitForClose(child.raw, 2000)) failure ??= new Error('Synthetic process did not close after termination.');
    }
  }
  if (failureChild && failureChild.raw.exitCode === null && failureChild.raw.signalCode === null) {
    try { await createKoboldCppProcessPort().stopProcess(failureChild); } catch (error) { failure ??= error; }
    if (failureChild.raw.exitCode === null && failureChild.raw.signalCode === null) {
      failureChild.raw.kill('SIGKILL');
      if (!await waitForClose(failureChild.raw, 2000)) failure ??= new Error('Failed synthetic process did not close after termination.');
    }
  }
  if (Number.isSafeInteger(descendantPid) && isProcessRunning(descendantPid)) {
    try { process.kill(descendantPid, 'SIGKILL'); } catch {}
    await waitForProcessState(descendantPid, false, 2000);
  }
  if (Number.isSafeInteger(failureDescendantPid) && isProcessRunning(failureDescendantPid)) {
    try { process.kill(failureDescendantPid, 'SIGKILL'); } catch {}
    await waitForProcessState(failureDescendantPid, false, 2000);
  }
}

const evidence = {
  result: failure ? 'fail' : 'pass',
  smoke_id: randomUUID(),
  runtime: process.version,
  platform: process.platform,
  windows_launcher_resolved: windowsLauncherResolved,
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
  completion_request_verified: completionRequestVerified,
  completion_result_validated: completionResult ?? null,
  readiness_timeout_elapsed_ms: readinessTimeoutElapsedMs,
  startup_failure_logged: startupFailureLogged,
  startup_output_verified: startupOutputVerified,
  port_conflict_recovered: portConflictRecovered,
  synthetic_wire_contracts_verified: wireContractsVerified,
  startup_diagnostics: startupDiagnostics,
  failure_child_stopped: failureChildStopped,
  failure_descendant_stopped: failureDescendantStopped,
  failure_listener_closed: failureListenerClosed,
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
