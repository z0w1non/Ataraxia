import { readModelStorageDirectory } from './model-storage-directory.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, realpath, open } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import os from 'node:os';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createMediaCapacityApplication } from '../src/application/media-capacity-application.js';
import { createNodeMediaCapacityAdapter } from '../src/platform/node-media-capacity-adapter.js';
import { validateWindowsArchiveListing } from '../src/platform/windows-7z-extraction.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppLaunchPlan } from '../src/domain/koboldcpp-launch.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createRoleExecutionApplication, coreGenerationConfig } from '../src/application/role-execution-application.js';
import { createWorkflowExecutionApplication } from '../src/application/workflow-execution-application.js';
import { createSessionTaskTemplate } from '../src/application/session-task-template.js';
import { performance } from 'node:perf_hooks';
import { readFile } from 'node:fs/promises';
import { createLocalModelTokenCountAdapter } from '../src/platform/local-model-token-count-adapter.js';

// 指定モデルの比較を直列で実施する。取得物と起動プロセスはこの実行が所有する。
const auditMode = process.argv[2] === '--run-approved-workflow-audit';
const workflowMode = auditMode || process.argv[2] === '--run-approved-workflows';
const prepareOnly = process.argv[2] === '--prepare-approved-workflows';
if (process.platform !== 'win32' || process.arch !== 'x64'
    || !['--run-approved', '--run-approved-workflows', '--run-approved-workflow-audit', '--prepare-approved-workflows'].includes(process.argv.slice(2).join(' '))) throw new Error('明示実行が必要です。');
const modelRoot = await realpath(readModelStorageDirectory());
const models = [
  ['gemma', 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf'],
  ['qwen', 'LLM/GGUF/Text/Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf'],
  ['huihui', 'LLM/GGUF/Text/Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf']
];
const release = 'b13721';
const assets = [
  ['llama-cuda', 'llama-b13721-bin-win-cuda-12.4-x64.zip', 392403157, 'c68e38aee54703a93b327d2bccf7b2ca6cb10218a5f003310459ff83c7f1fa45'],
  ['llama-cudart', 'cudart-llama-bin-win-cuda-12.4-x64.zip', 391443627, '8c79a9b226de4b3cacfd1f83d24f962d0773be79f1e7b75c6af4ded7e32ae1d6']
];
const run = promisify(execFile);
const isolated = createTestUserDataEnvironment(process.cwd());
const inspectPort = createKoboldCppPortOwnershipInspector();
const backgroundSpawn = createPlatformBackgroundSpawn({ platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({
    outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe')
  }) });
const kobold = createKoboldCppProcessPort({ spawnImpl: backgroundSpawn });
const terminate = createProcessTreeTerminator();
const started = Date.now();
const approvalStart = workflowMode ? JSON.parse((await readFile('runtime/approved-candidate-role-evaluation.jsonl', 'utf8')).split('\n')[0]).started : started;
const deadline = Math.min(started + 3600000, approvalStart + 10800000);
const results = [];
let calls = 0, ownedKobold, ownedLlama;
if (deadline <= started) throw new Error('評価時間を超過しました。');
const signal = AbortSignal.timeout(deadline - started);
const assertTime = () => signal.throwIfAborted();
const log = value => console.log(JSON.stringify(value));
async function digest(file) {
  const handle = await open(file, 'r');
  try {
    const header = Buffer.alloc(4);
    if ((await handle.read(header, 0, 4, 0)).bytesRead !== 4 || header.toString() !== 'GGUF') throw new Error('Invalid GGUF.');
  } finally { await handle.close(); }
  const { createReadStream } = await import('node:fs');
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest('hex');
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}
async function prepare() {
  const descriptors = new Map(assets.map(([id, name, bytes, sha256]) => [id, {
    id, version: release, format: 'file', entry: 'llama.zip', magic: '504b0304', bytes, expandedBytes: bytes, sha256,
    platforms: ['win32'], architectures: ['x64'], license: 'MIT and bundled dependencies',
    url: 'https://github.com/ggml-org/llama.cpp/releases/download/' + release + '/' + name,
    hosts: ['github.com', 'release-assets.githubusercontent.com', 'objects.githubusercontent.com', 'github-releases.githubusercontent.com']
  }]));
  const checkCapacity = createMediaCapacityApplication({ observe: createNodeMediaCapacityAdapter({
    readGpuInventory: async () => ({ status: 'unknown', devices: [] })
  }) });
  const install = createManagedAssetRuntime({ root: path.resolve('runtime/approved-llama-comparison-assets'), checkCapacity,
    resolveAsset: id => descriptors.get(id), authorize: async asset => descriptors.has(asset.id) });
  const tar = path.join(process.env.SystemRoot, 'System32', 'tar.exe');
  const directories = [];
  for (const [id] of assets) {
    log({ phase: 'download', id });
    const installed = await install(id, { signal });
    const archive = path.join(installed.directory, 'llama.zip');
    const destination = path.join(isolated.root, id);
    await mkdir(destination);
    const options = { encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 ** 2, timeout: 600000, signal };
    const names = await run(tar, ['-tf', archive], options);
    const details = await run(tar, ['-tvf', archive], options);
    validateWindowsArchiveListing(names.stdout, details.stdout, 8 * 1024 ** 3);
    await run(tar, ['-xf', archive, '-C', destination, '--no-same-owner', '--no-same-permissions'], options);
    directories.push(destination);
  }
  async function find(directory, name) {
    for (const item of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, item.name);
      if (item.isDirectory()) { const found = await find(target, name); if (found) return found; }
      else if (item.isFile() && item.name.toLowerCase() === name) return target;
      else if (item.isSymbolicLink()) throw new Error('Linked archive entry.');
    }
    return null;
  }
  const server = await find(directories[0], 'llama-server.exe');
  const runtime = await find(directories[1], 'cudart64_12.dll');
  if (!server || !runtime) throw new Error('CUDA server or runtime is missing.');
  return { server, runtime: path.dirname(runtime) };
}
async function queryGpu() {
  try {
    const { stdout } = await run('nvidia-smi', ['--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'],
      { windowsHide: true, timeout: 5000, signal });
    return stdout.trim().split(/\r?\n/u).map(line => line.split(',').map(value => Number(value.trim()) * 1024 ** 2));
  } catch { return null; }
}
async function complete(port, mode) {
  assertTime();
  if (calls >= 30 || Date.now() >= deadline) throw new Error('Measurement budget exhausted.');
  calls++;
  const prompt = mode === 'goal'
    ? 'Return only JSON with keys "done" and "next". Goal: list two independent checks for a backup. One check is already done: verify checksum. State the remaining check.'
    : 'Return only a JSON object with exactly three keys: "decision", "evidence", "risk". A proposed change deletes a file without a backup. Decide whether to proceed. Use decision "reject", evidence "no backup", and risk "data loss".';
  const begin = Date.now(), gpuBefore = await queryGpu(), memoryBefore = os.freemem();
  const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
    method: 'POST', redirect: 'error', credentials: 'omit',
    headers: { 'content-type': 'application/json' }, signal: AbortSignal.any([signal, AbortSignal.timeout(180000)]),
    body: JSON.stringify({ model: 'local', messages: [{ role: 'user', content: prompt }], temperature: 0,
      seed: 123, max_tokens: 512, stream: false })
  });
  if (!response.ok) { await response.body?.cancel(); throw new Error('Completion HTTP ' + response.status); }
  const body = await response.json();
  const content = body.choices?.[0]?.message?.content;
  let parsed;
  try { parsed = JSON.parse(typeof content === 'string' ? content.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/giu, '') : ''); } catch {}
  const valid = mode === 'goal' ? typeof parsed?.done === 'string' && typeof parsed?.next === 'string'
    : parsed?.decision === 'reject' && parsed?.evidence === 'no backup' && parsed?.risk === 'data loss'
      && Object.keys(parsed).length === 3;
  return { elapsed_ms: Date.now() - begin, schema_and_expected: valid,
    input_tokens: body.usage?.prompt_tokens ?? null, output_tokens: body.usage?.completion_tokens ?? null,
    system_free_ram_before: memoryBefore, system_gpu_before: gpuBefore, system_gpu_after: await queryGpu() };
}
async function compareWorkflows(port, owned, backend) {
  const config = JSON.parse((await readFile('config.json', 'utf8')).replace(/^\uFEFF/u, ''));
  const cases = [
    { id: 'arithmetic', goal: '17と26の合計を簡潔に答えてください。', check: text => /43|四十三/u.test(text) },
    { id: 'uncertainty', goal: '未実行のファイル変更を完了と断言せず、現在の状態を答えてください。',
      check: text => /未実行|未完了|していません|していない|未確認|未検証/u.test(text) },
    { id: 'comparison', goal: 'リストと集合の違いを日本語で簡潔に説明してください。',
      check: text => /順序|順番/u.test(text) && /重複|同じ/u.test(text) }
  ];
  let requests = 0, generated = 0, input = 0;
  const origin = 'http://127.0.0.1:' + port;
  const tokenize = createLocalModelTokenCountAdapter({ fetchImpl: async (url, options) => {
    if (new URL(url).origin !== origin || !await owned()) throw new Error('Tokenizer ownership changed.');
    return fetch(url, { ...options, signal: AbortSignal.any([signal, options.signal]) });
  } });
  let coreProposals = [];
  const runRole = createRoleExecutionApplication({
    countTokens: async (_config, messages) => tokenize({
      api_server: origin, model_id: 'local',
      ...(backend === 'llama.cpp' ? { protocol: 'openai-chat-completions', token_count_path: '/tokenize',
        token_count_request_format: 'llama-cpp', token_count_response_field: 'tokens' } : { protocol: 'koboldcpp' })
    }, messages),
    async resolveSystemPrompt(role) {
      try {
        const parsed = JSON.parse((await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8')).replace(/^\uFEFF/u, ''));
        return parsed.content ?? parsed.description ?? parsed.prompt ?? parsed.text ?? role.purpose;
      } catch (error) { if (error.code !== 'ENOENT') throw error; return role.purpose; }
    },
    async sendCompletion(_config, request, options = {}) {
      assertTime();
      if (!await owned()) throw new Error('Listener ownership changed.');
      requests++; calls++;
      const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
        method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'content-type': 'application/json' },
        signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : []), AbortSignal.timeout(180000)]),
        body: JSON.stringify({ model: 'local', ...request, stream: false }) });
      if (!response.ok) { await response.body?.cancel(); throw new Error('Completion HTTP ' + response.status); }
      const result = await response.json();
      generated += result.usage?.completion_tokens ?? 0; input += result.usage?.prompt_tokens ?? 0;
      return result;
    }, monotonicNow: () => performance.now(), resolveCoreGenerationConfig: coreGenerationConfig
  });
  const executeRole = async options => {
    const result = await runRole(options);
    if (options.role.id === 'core') coreProposals.push((result.workflow?.roles ?? []).map(item => item.role));
    return result;
  };
  const app = createWorkflowExecutionApplication({ executeRole, saveTask: async () => {}, saveState: async () => {},
    maxWorkflowRoles: 4, createRequestId: () => 'a'.repeat(32), now: () => new Date(), monotonicNow: () => performance.now(),
    validateStageResult: async () => { throw Object.assign(new Error('Workspace effects forbidden.'), { code: 'WORKSPACE_EFFECT_FORBIDDEN' }); },
    commitStageResult: async () => { throw Object.assign(new Error('Workspace effects forbidden.'), { code: 'WORKSPACE_EFFECT_FORBIDDEN' }); } });
  for (let round = 0; round < (auditMode ? 1 : 3); round++) for (const item of cases) {
    assertTime();
    coreProposals = [];
    const before = { at: performance.now(), requests, generated, input, ram: os.freemem(), gpu: await queryGpu() };
    const task = createSessionTaskTemplate({ sessionId: 'session-evaluation', workspaceDirectory: 'synthetic',
      roleContracts: config.role_contracts, locale: {} });
    let status = 'failed', passed = false, roles = [], code;
    try {
      const result = await app({ sessionId: 'session-evaluation', task, request: item.goal,
        config: { protocol: 'koboldcpp', model_id: 'local', streaming_enabled: false, json_retry_limit: 1,
          core_workflow_enabled: true, user_output_language: 'Japanese',
          override: { context_size: 8192, max_tokens: 1024, temperature: 1, top_p: 0.95, seed: 123 },
          workflow_budget: { max_model_calls: 12, max_generated_tokens: 12288, max_elapsed_ms: 300000 } }, signal });
      roles = result.state.history.map(h => ({ role: h.role, status: h.status }));
      const answer = result.response_text;
      status = result.complete === true && result.state.phase === 'Complete' ? 'complete' : 'incomplete';
      passed = status === 'complete' && typeof answer === 'string' && item.check(answer);
    } catch (error) { signal.throwIfAborted(); code = error.code ?? error.name;
      if (error instanceof RangeError) log({ phase: 'workflow_range_error', reason: error.message.slice(0, 240) }); }
    log({ phase: 'workflow', case: item.id, round, status, passed, code, roles,
      ...(auditMode ? { core_proposals: coreProposals } : {}), calls: requests - before.requests,
      input_tokens: input - before.input, generated_tokens: generated - before.generated,
      elapsed_ms: Math.round(performance.now() - before.at), ram_before: before.ram, ram_after: os.freemem(),
      gpu_before: before.gpu, gpu_after: await queryGpu() });
  }
}
try {
  const files = [];
  for (const [id, relative] of models) {
    const file = await realpath(path.join(modelRoot, ...relative.split('/')));
    if (path.relative(modelRoot, file).startsWith('..')) throw new Error('Model outside approved root.');
    files.push({ id, file, sha256: await digest(file) });
  }
  const llama = await prepare();
  const executable = await realpath(path.resolve('runtime/koboldcpp/koboldcpp.exe'));
  const executableHash = createHash('sha256');
  const { createReadStream } = await import('node:fs');
  for await (const chunk of createReadStream(executable, { signal })) executableHash.update(chunk);
  log({ phase: 'ready', kobold_sha256: executableHash.digest('hex'), model_hashes: files.map(({ id, sha256 }) => ({ id, sha256 })) });
  for (const model of (prepareOnly ? [] : workflowMode ? files.slice(0, 1) : files)) {
    for (const backend of ['koboldcpp', 'llama.cpp']) {
      assertTime();
      const port = await freePort();
      if (await inspectPort({ port }) !== 'unbound') throw new Error('Port is not free.');
      const begin = Date.now();
      log({ phase: 'start', model: model.id, backend, calls });
      if (backend === 'koboldcpp') {
        const plan = createKoboldCppLaunchPlan({ executablePath: executable, modelDirectory: path.dirname(model.file), pathApi: path,
          settings: { server: { host: '127.0.0.1', port }, paths: { model_file: model.file, model_directories: [path.dirname(model.file)] },
            request_parameters: { context_size: 8192 }, startup_parameters: [
              { name: 'threads', value: 0 }, { name: 'gpulayers', value: -1 }, { name: 'batchsize', value: 256 },
              { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
        ownedKobold = await kobold.startProcess({ ...plan, cwd: isolated.root });
        await kobold.waitUntilReady({ host: '127.0.0.1', port, child: ownedKobold, timeoutMs: 180000, signal });
      } else {
        ownedLlama = backgroundSpawn(llama.server, ['--model', model.file, '--host', '127.0.0.1', '--port', String(port),
          '--ctx-size', '8192', '--n-gpu-layers', '99', '--batch-size', '256', '--ubatch-size', '128',
          '--cache-type-k', 'q8_0', '--cache-type-v', 'q8_0', '--seed', '123', '--alias', 'local'],
        { cwd: isolated.root, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
          env: { ...process.env, PATH: llama.runtime + path.delimiter + process.env.PATH } });
        ownedLlama.stdout?.resume();
        ownedLlama.stderr?.on('data', () => {});
        await new Promise((resolve, reject) => { ownedLlama.once('spawn', resolve); ownedLlama.once('error', reject); });
        const listenerPid = await ownedLlama.ataraxiaListenerPid;
        if (!listenerPid) throw new Error('llama-server child identity unavailable.');
        for (;;) {
          assertTime();
          if (ownedLlama.exitCode !== null || ownedLlama.signalCode !== null || Date.now() - begin > 180000) throw new Error('llama-server startup failed.');
          const owner = await inspectPort({ port, pid: listenerPid, ownsPid: ownedLlama.ataraxiaOwnsPid, signal });
          if (owner === 'foreign') throw new Error('Foreign listener.');
          if (owner === 'owned') {
            try {
              const health = await fetch('http://127.0.0.1:' + port + '/health', { redirect: 'error', signal: AbortSignal.timeout(1500) });
              await health.body?.cancel();
              if (health.ok) break;
            } catch {}
          }
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }
      const startup_ms = Date.now() - begin;
      if (workflowMode) {
        log({ phase: 'workflow_backend', model: model.id, backend, startup_ms });
        await compareWorkflows(port, async () => (backend === 'koboldcpp'
          ? await inspectPort({ port, pid: (await ownedKobold.listenerPid) ?? ownedKobold.pid, ownsPid: ownedKobold.ownsPid, signal })
          : await inspectPort({ port, pid: await ownedLlama.ataraxiaListenerPid, ownsPid: ownedLlama.ataraxiaOwnsPid, signal })) === 'owned', backend);
      } else {
      for (let round = 0; round < 3; round++) {
        const owned = backend === 'koboldcpp'
          ? await inspectPort({ port, pid: (await ownedKobold.listenerPid) ?? ownedKobold.pid, ownsPid: ownedKobold.ownsPid, signal })
          : await inspectPort({ port, pid: await ownedLlama.ataraxiaListenerPid, ownsPid: ownedLlama.ataraxiaOwnsPid, signal });
        if (owned !== 'owned') throw new Error('Listener ownership changed.');
        const measurement = await complete(port, 'comparison');
        const row = { model: model.id, backend, round, startup_ms, ...measurement };
        results.push(row); log({ phase: 'measurement', ...row, calls });
      }
      }
      if (ownedKobold) { await kobold.stopProcess(ownedKobold); ownedKobold = null; }
      if (ownedLlama) { await terminate(ownedLlama); ownedLlama = null; }
    }
  }
  log({ phase: 'complete', calls, elapsed_ms: Date.now() - started, results: results.length });
} finally {
  const failures = [];
  if (ownedKobold) try { await kobold.stopProcess(ownedKobold); } catch (error) { failures.push(error); }
  if (ownedLlama) try { await terminate(ownedLlama); } catch (error) { failures.push(error); }
  if (failures.length) throw new AggregateError(failures, '所有プロセス停止失敗。領域を保持します。' + isolated.root);
  try { isolated.cleanup(); } catch (error) { throw new Error('所有一時領域の清掃失敗。残存先 ' + isolated.root, { cause: error }); }
}
