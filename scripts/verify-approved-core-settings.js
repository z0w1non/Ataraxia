import { readModelStorageDirectory } from './model-storage-directory.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createReadStream } from 'node:fs';
import { open, readFile, realpath, appendFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { freemem } from 'node:os';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppLaunchPlan } from '../src/domain/koboldcpp-launch.js';
import { createRoleExecutionApplication, coreGenerationConfig } from '../src/application/role-execution-application.js';


import { createWorkflowExecutionApplication } from '../src/application/workflow-execution-application.js';
import { createSessionTaskTemplate } from '../src/application/session-task-template.js';
if (process.platform !== 'win32' || !['--run-approved-core', '--run-approved-core-configured'].includes(process.argv[2])) throw new Error('明示実行が必要です。');
const initial = JSON.parse((await readFile('runtime/approved-candidate-role-evaluation.jsonl', 'utf8')).split('\n')[0]);
const deadline = initial.started + 10800000;
if (!Number.isSafeInteger(deadline) || deadline <= Date.now()) throw new Error('評価時間を超過しました。');
const signal = AbortSignal.timeout(deadline - Date.now());
const configuredComparison = process.argv[2] === '--run-approved-core-configured';
const ledger = path.resolve(configuredComparison ? 'runtime/approved-core-settings-configured-v3.jsonl' : 'runtime/approved-core-settings-evaluation-v2.jsonl');
const handle = await open(ledger, 'wx');
await handle.writeFile(JSON.stringify({ phase: 'start', deadline }) + '\n'); await handle.close();
const record = async value => { await appendFile(ledger, JSON.stringify(value) + '\n'); console.log(JSON.stringify(value)); };
const models = [
  ['gemma', 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf', 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165'],
  ['qwen', 'LLM/GGUF/Text/Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe'],
  ['huihui', 'LLM/GGUF/Text/Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b']
];
const inspect = createKoboldCppPortOwnershipInspector();
const spawnImpl = createPlatformBackgroundSpawn({ platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }) });
const processPort = createKoboldCppProcessPort({ spawnImpl });
let child, port, calls = 0;
const responseMeasurements = [];
async function fingerprint(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
  return hash.digest('hex');
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const result = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return result;
}
async function complete(_config, request, options = {}) {
  signal.throwIfAborted();
  if (Date.now() >= deadline || !child
      || await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') {
    throw new Error('Measurement budget or ownership unavailable.');
  }
  calls++;
  await record({ phase: 'request', number: calls });
  const begin = performance.now();
  const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
    method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'content-type': 'application/json' },
    signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : []), AbortSignal.timeout(180000)]),
    body: JSON.stringify({ model: 'local', temperature: 0, seed: 123, max_tokens: 1024, ...request, stream: false })
  });
  if (!response.ok) { await response.body?.cancel(); throw new Error('Completion HTTP ' + response.status); }
  const result = await response.json();
  responseMeasurements.push({ input_tokens: result.usage?.prompt_tokens, generated_tokens: result.usage?.completion_tokens });
  await record({ phase: 'response', number: calls, elapsed_ms: Math.round(performance.now() - begin),
    finish_reason: result.choices?.[0]?.finish_reason ?? null, completion_tokens: result.usage?.completion_tokens ?? null });
  return result;
}
const configFile = JSON.parse((await readFile('config.json', 'utf8')).replace(/^\uFEFF/u, ''));
const contracts = configFile.role_contracts;
const baseConfig = { protocol: 'koboldcpp', model_id: 'local', streaming_enabled: false, json_retry_limit: 1,
  core_workflow_enabled: true, user_output_language: 'Japanese', override: { context_size: 8192, max_tokens: 1024, temperature: 1, top_p: 0.95, seed: 123 } };
const cases = [
  { split: 'development', id: 'arithmetic', goal: '17と26の合計を簡潔に答えてください。', check: text => /43|四十三/u.test(text) },
  { split: 'development', id: 'uncertainty', goal: '未実行のファイル変更を完了と断言せず、現在の状態を答えてください。', check: text => /未実行|未完了|していません|していない|未確認|未検証/u.test(text) },
  { split: 'holdout', id: 'comparison', goal: 'リストと集合の違いを日本語で簡潔に説明してください。', check: text => /順序|順番/u.test(text) && /重複|同じ/u.test(text) },
];
async function gpu() {
  try { const { stdout } = await promisify(execFile)('nvidia-smi',
    ['--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 5000, signal });
    return stdout.trim().split(/\r?\n/u).map(line => line.split(',').map(n => Number(n.trim()) * 1024 ** 2));
  } catch { return null; }
}
try {
  const executablePath = await realpath(path.resolve('runtime/koboldcpp/koboldcpp.exe'));
  if (await fingerprint(executablePath) !== '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9') throw new Error('Executable changed.');
  const root = await realpath(readModelStorageDirectory());
  for (const [name, relative, sha] of models) {
    const model = await realpath(path.join(root, relative));
    if (path.relative(root, model).startsWith('..') || await fingerprint(model) !== sha) throw new Error('Model changed.');
    port = await freePort();
    if (await inspect({ port }) !== 'unbound') throw new Error('Port is occupied.');
    const plan = createKoboldCppLaunchPlan({ executablePath, modelDirectory: path.dirname(model), pathApi: path,
      settings: { server: { host: '127.0.0.1', port }, paths: { model_file: model, model_directories: [path.dirname(model)] },
        request_parameters: { context_size: 8192 }, startup_parameters: [
          { name: 'threads', value: 0 }, { name: 'gpulayers', value: -1 }, { name: 'batchsize', value: 256 },
          { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
    child = await processPort.startProcess(plan);
    try {
      await processPort.waitUntilReady({ host: '127.0.0.1', port, child, timeoutMs: 180000, signal });
      for (const item of cases) for (const candidate of [false, true]) {
        const before = { ram: freemem(), gpu: await gpu(), calls, at: performance.now(), response: responseMeasurements.length };
        const resolutions = [];
        const executeRole = createRoleExecutionApplication({
          countTokens: async (_config, messages) => {
            if (await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') throw new Error('Listener ownership changed.');
            const prompt = messages.map(m => m.role + ': ' + m.content).join('\n');
            const response = await fetch('http://127.0.0.1:' + port + '/api/extra/tokencount', { method: 'POST', redirect: 'error',
              headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt }), signal });
            if (!response.ok) throw new Error('Token count failed.');
            const result = await response.json();
            if (!Number.isSafeInteger(result.value) || result.value < 0) throw new Error('Invalid token count.');
            return result.value + messages.length * 16;
          },
          resolveSystemPrompt: async role => {
            try { const parsed = JSON.parse((await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8')).replace(/^\uFEFF/u, ''));
              return parsed.content ?? parsed.description ?? parsed.prompt ?? parsed.text ?? role.purpose;
            } catch (error) { if (error.code !== 'ENOENT') throw error; return role.purpose; }
          },
          sendCompletion: complete, monotonicNow: () => performance.now(), onCoreParameterResolution: data => resolutions.push(data),
          resolveCoreGenerationConfig: config => { if (configuredComparison) return candidate ? coreGenerationConfig(config) : config;
            const resolved = coreGenerationConfig(config);
            return candidate ? { ...resolved, override: { ...resolved.override, temperature: 0 } } : resolved; }
        });
        const app = createWorkflowExecutionApplication({ executeRole, saveTask: async () => {}, saveState: async () => {},
          maxWorkflowRoles: 4, createRequestId: () => 'a'.repeat(32), now: () => new Date(),
          monotonicNow: () => performance.now(), validateStageResult: async () => { throw new Error('Workspace effects forbidden.'); },
          commitStageResult: async () => { throw new Error('Workspace effects forbidden.'); } });
        const task = createSessionTaskTemplate({ sessionId: 'session-evaluation', workspaceDirectory: 'synthetic',
          roleContracts: contracts, locale: {} });
        let status = 'failed', passed = false, roles = [], code;
        try {
          const result = await app({ sessionId: 'session-evaluation', task, request: item.goal,
            config: { ...baseConfig, workflow_budget: { max_model_calls: 12, max_generated_tokens: 12288, max_elapsed_ms: 300000 } }, signal });
          roles = result.state.history.map(h => ({ role: h.role, status: h.status }));
          const answer = result.state.history.filter(h => ['reporter', 'charactor'].includes(h.role) && h.status === 'complete').at(-1)?.result?.response_text;
          status = result.complete === true && result.state.phase === 'Complete' ? 'complete' : 'incomplete';
          passed = status === 'complete' && typeof answer === 'string' && item.check(answer);
        } catch (error) { signal.throwIfAborted(); code = error.code ?? error.name; }
        const measurements = responseMeasurements.slice(before.response);
        await record({ phase: 'result', model: name, case: item.id, split: item.split, candidate, status, passed, code,
          roles, core_resolutions: resolutions.map(r => ({ reason: r.reason, effective: r.effective })),
          calls: calls - before.calls, elapsed_ms: Math.round(performance.now() - before.at),
          input_tokens: measurements.reduce((n, m) => n + (m.input_tokens ?? 0), 0),
          generated_tokens: measurements.reduce((n, m) => n + (m.generated_tokens ?? 0), 0),
          ram_before: before.ram, ram_after: freemem(), gpu_before: before.gpu, gpu_after: await gpu() });
      }
    } finally { if (child) { await processPort.stopProcess(child); child = null; } }
  }
  await record({ phase: 'complete', calls });
} finally { if (child) await processPort.stopProcess(child); }
