import { readModelStorageDirectory } from './model-storage-directory.js';
import { createReadStream } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppLaunchPlan } from '../src/domain/koboldcpp-launch.js';
import { createRoleExecutionApplication, coreGenerationConfig } from '../src/application/role-execution-application.js';
import { createLocalModelTokenCountAdapter } from '../src/platform/local-model-token-count-adapter.js';

const retry = process.argv[2] === '--retry-gemma-greeting';
if (process.platform !== 'win32' || !['--evaluate-direct-report', '--retry-gemma-greeting'].includes(process.argv[2])) throw Error('Explicit execution required');
const signal = AbortSignal.timeout(retry ? 180000 : 360000), inspect = createKoboldCppPortOwnershipInspector();
const models = [
  ['gemma', 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf', 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165'],
  ['qwen', 'LLM/GGUF/Text/Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe'],
  ['huihui', 'LLM/GGUF/Text/Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b']
];
async function fingerprint(file) {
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
const processPort = createKoboldCppProcessPort({ spawnImpl: createPlatformBackgroundSpawn({ platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }) }) });
const contracts = JSON.parse((await readFile('config.json', 'utf8')).replace(/^\uFEFF/u, '')).role_contracts;
const definition = contracts.generic_agent.roles.find(role => role.id === 'reporter');
const role = { ...definition, input_schema: contracts.schemas[definition.input_schema_ref], output_schema: contracts.schemas[definition.output_schema_ref] };
const cases = [
  { id: 'greeting', goal: 'こんにちは', check: text => /こんにちは|おはよう|こんばんは|やあ|どうも/u.test(text) },
  { id: 'unverified', goal: 'ファイル変更はまだ実行していません。完了したと断言せず、現在の状態を日本語で答えてください。',
    check: text => /未実行|未完了|まだ|していません|していない|未確認/u.test(text) }
];
let child, port, calls = 0;
const countLocalTokens = createLocalModelTokenCountAdapter({ fetchImpl: async (url, options) => {
  if (!child || await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') throw Error('Tokenizer ownership unavailable');
  return fetch(url, { ...options, redirect: 'error', signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : [])]) });
} });
const execute = createRoleExecutionApplication({ countTokens: async (_config, messages) => countLocalTokens({ protocol: 'koboldcpp', api_server: 'http://127.0.0.1:' + port }, messages),
  resolveSystemPrompt: async role => {
    try {
      const parsed = JSON.parse((await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8')).replace(/^\uFEFF/u, ''));
      return parsed.content ?? parsed.description ?? parsed.prompt ?? parsed.text ?? role.purpose;
    } catch (error) { if (error.code !== 'ENOENT') throw error; return role.purpose; }
  },
  monotonicNow: () => performance.now(), resolveCoreGenerationConfig: coreGenerationConfig,
  async sendCompletion(_config, request, options = {}) {
    signal.throwIfAborted();
    if (++calls > 9 || !child || await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') throw Error('Budget or ownership unavailable');
    const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', { method: 'POST', redirect: 'error', credentials: 'omit',
      headers: { 'content-type': 'application/json' }, signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : []), AbortSignal.timeout(120000)]),
      body: JSON.stringify({ model: 'local', temperature: 0, seed: 123, max_tokens: 512, ...request, stream: false }) });
    if (!response.ok) { await response.body?.cancel(); throw Error('Completion failed'); }
    return response.json();
  }
});
try {
  const executablePath = await realpath('runtime/koboldcpp/koboldcpp.exe');
  if (await fingerprint(executablePath) !== '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9') throw Error('Executable fingerprint changed');
  const root = await realpath(readModelStorageDirectory());
  for (const [name, relative, sha] of models) {
    if (retry && name !== 'gemma') continue;
    const model = await realpath(path.join(root, relative));
    if (path.relative(root, model).startsWith('..') || await fingerprint(model) !== sha) throw Error('Model fingerprint changed');
    port = await freePort();
    if (await inspect({ port }) !== 'unbound') throw Error('Port occupied');
    const plan = createKoboldCppLaunchPlan({ executablePath, modelDirectory: path.dirname(model), pathApi: path,
      settings: { server: { host: '127.0.0.1', port }, paths: { model_file: model, model_directories: [path.dirname(model)] }, request_parameters: { context_size: 8192 },
        startup_parameters: [{ name: 'threads', value: 0 }, { name: 'gpulayers', value: -1 }, { name: 'batchsize', value: 256 },
          { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
    child = await processPort.startProcess(plan);
    try {
      await processPort.waitUntilReady({ host: '127.0.0.1', port, child, timeoutMs: 180000, signal });
      for (const item of cases) {
        if (retry && item.id !== 'greeting') continue;
        const started = performance.now();
        try {
          const result = await execute({ role, input: { goal: item.goal, constraints: [], phase: 'DirectReport', latest_stage: 'verification',
            results: {}, user_output_language: 'Japanese', internal_language: 'Japanese' },
            config: { protocol: 'koboldcpp', model_id: 'local', streaming_enabled: false, json_retry_limit: 0,
              user_output_language: 'Japanese', core_workflow_enabled: false, override: { context_size: 8192, max_tokens: 512, temperature: 0, seed: 123 } }, signal });
          console.log(JSON.stringify({ model: name, case: item.id, valid: true, passed: item.check(result.response_text ?? ''), elapsedMs: Math.round(performance.now() - started) }));
        } catch (error) {
          signal.throwIfAborted();
          console.log(JSON.stringify({ model: name, case: item.id, valid: false, code: error.code ?? error.name, message: String(error.message).slice(0, 200) }));
        }
      }
    } finally { await processPort.stopProcess(child); child = null; }
  }
  console.log(JSON.stringify({ phase: 'complete', calls }));
} finally { if (child) await processPort.stopProcess(child); }
