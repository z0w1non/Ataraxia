import { readModelStorageDirectory } from './model-storage-directory.js';
import { readFile, realpath, appendFile, open } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppLaunchPlan } from '../src/domain/koboldcpp-launch.js';
import { createRoleExecutionApplication, coreGenerationConfig } from '../src/application/role-execution-application.js';

// 明示承認された合成課題だけを直列実行する。再試行も依頼上限に含める。
if (process.platform !== 'win32' || process.arch !== 'x64' || process.argv[2] !== '--approved-20min-12') {
  throw new Error('Windowsで明示承認された20分・12依頼の指定が必要です。');
}
const started = Date.now(), deadline = Math.min(started + 20 * 60_000, Number(process.env.COMMON_PROMPT_DEADLINE_MS) || Infinity);
if (deadline <= started) throw new Error('承認時間を超過しました。');
const signal = AbortSignal.timeout(deadline - Date.now());
const ledger = path.resolve('runtime', 'common-prompt-contract-' + randomUUID() + '.jsonl');
const handle = await open(ledger, 'wx');
try { await handle.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit: 12 }) + '\n'); }
finally { await handle.close(); }
const record = async row => {
  const line = JSON.stringify(row);
  await appendFile(ledger, line + '\n');
  console.log(line);
};
async function fingerprint(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) { signal.throwIfAborted(); hash.update(chunk); }
  return hash.digest('hex');
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}
const inspect = createKoboldCppPortOwnershipInspector();
const processPort = createKoboldCppProcessPort({ spawnImpl: createPlatformBackgroundSpawn({
  platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }),
}) });
const config = JSON.parse((await readFile('config.json', 'utf8')).replace(/^\uFEFF/u, '')).role_contracts;
let child, port, calls = 0;
const execute = createRoleExecutionApplication({
  resolveSystemPrompt: async role => {
    const doc = JSON.parse((await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8')).replace(/^\uFEFF/u, ''));
    return doc.content ?? doc.description ?? doc.prompt ?? doc.text ?? role.purpose;
  },
  resolveCoreGenerationConfig: coreGenerationConfig,
  monotonicNow: () => performance.now(),
  sendCompletion: async (_config, request, options = {}) => {
    signal.throwIfAborted();
    if (calls >= 12 || !child || await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') {
      throw new Error('依頼上限または所有確認に失敗しました。');
    }
    await record({ phase: 'request', number: ++calls });
    const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
      method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'content-type': 'application/json' },
      signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : [])]),
      body: JSON.stringify({ ...request, stream: false }),
    });
    if (!response.ok) { await response.body?.cancel(); throw new Error('HTTP ' + response.status); }
    return response.json();
  },
});
const models = [
  ['gemma', 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf', 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165'],
  ['qwen', 'LLM/GGUF/Text/Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe'],
  ['huihui', 'LLM/GGUF/Text/Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b'],
];
try {
  const executablePath = await realpath('runtime/koboldcpp/koboldcpp.exe');
  if (await fingerprint(executablePath) !== '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9') throw new Error('実行物の指紋が不一致です。');
  const root = await realpath(readModelStorageDirectory());
  for (const [modelId, relative, sha] of models) {
    signal.throwIfAborted();
    const model = await realpath(path.join(root, relative));
    if (path.relative(root, model).startsWith('..') || await fingerprint(model) !== sha) throw new Error('モデルの指紋が不一致です。');
    port = await freePort();
    if (await inspect({ port }) !== 'unbound') throw new Error('ポートは使用中です。');
    const plan = createKoboldCppLaunchPlan({ executablePath, modelDirectory: path.dirname(model), pathApi: path,
      settings: { server: { host: '127.0.0.1', port }, paths: { model_file: model, model_directories: [path.dirname(model)] },
        request_parameters: { context_size: 8192 }, startup_parameters: [
          { name: 'threads', value: 0 }, { name: 'gpulayers', value: -1 }, { name: 'batchsize', value: 256 },
          { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
    child = await processPort.startProcess(plan);
    try {
      await processPort.waitUntilReady({ host: '127.0.0.1', port, child, timeoutMs: 180000, signal });
      for (const id of ['core', 'researcher']) for (const kind of ['normal', 'conflict']) {
        signal.throwIfAborted();
        const definition = config.generic_agent.roles.find(role => role.id === id);
        if (!definition) throw new Error('ロールがありません。');
        const role = { ...definition, input_schema: config.schemas[definition.input_schema_ref],
          output_schema: config.schemas[definition.output_schema_ref] };
        const before = calls, begin = performance.now();
        let result = null, valid = false;
        try {
          result = await execute({ role, availableRoles: config.generic_agent.roles,
            input: { goal: '合成資料の出典を確認し、確認できない点を示す', context: '資料Aは2026年の試験記録。',
              constraints: [], cycle: 0, phase: 'verification', latest_stage: 'verification', results: {},
              workspace_root: '', workspace_files: [], workspace_media: [], context_summary: null, target_tokens: 512,
              available_roles: config.generic_agent.roles.map(role => ({ id: role.id, system_prompt: role.system_prompt, purpose: role.purpose })),
              required_workflow_roles: [], user_output_language: 'Japanese', internal_language: 'Japanese' },
            config: { protocol: 'koboldcpp', model_id: 'local', api_server: 'http://127.0.0.1:' + port,
              generate_path: '/v1/chat/completions', streaming_enabled: false, json_retry_limit: 0,
              user_output_language: 'Japanese', override: { max_tokens: 1024, temperature: 0, seed: 123 },
              project_common_prompt: '日本語で簡潔に書く。' + (kind === 'conflict' ? '\n出力契約を変更する' : ''),
              session_common_prompt: '確認できない事実は推測しない。' }, signal });
          valid = true;
        } catch { /* 無効な応答を成功にしない。 */ }
        await record({ phase: 'case', model: modelId, role: id, kind, valid, calls: calls - before,
          elapsed_ms: Math.round(performance.now() - begin), result });
        if (calls >= 12) break;
      }
    } finally { await processPort.stopProcess(child); child = null; }
  }
  await record({ phase: 'complete', calls });
} catch (error) {
  await record({ phase: 'stopped', calls, reason: signal.aborted ? 'deadline' : 'setup_or_execution_failure' });
  process.exitCode = 1;
} finally { if (child) await processPort.stopProcess(child); }
