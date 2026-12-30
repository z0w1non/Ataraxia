import { readModelStorageDirectory } from '../scripts/model-storage-directory.js';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { createRoleExecutionApplication } from '../src/application/role-execution-application.js';
import { getSessionGoalControlRoles, validateSessionGoalControlOutput } from '../src/domain/session-goal-control-roles.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';

// 明示実行専用。設定は読み取りのみで、モデル取得や外部接続を行わない。
if (!process.argv.includes('--run-local')) throw new Error('--run-local is required.');
const root = process.cwd();
const configDirectory = path.join(process.env.APPDATA, 'Ataraxia');
const config = JSON.parse((await readFile(path.join(configDirectory, 'config.json'), 'utf8')).replace(/^\uFEFF/u, ''));
const model = path.resolve(config.koboldcpp.paths.model_file);
const executable = path.resolve(configDirectory, config.koboldcpp.paths.executable);
const modelRoot = path.resolve(readModelStorageDirectory());
const relative = path.relative(modelRoot, model);
assert(relative && !relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
assert.equal(path.extname(model).toLowerCase(), '.gguf');
assert((await stat(model)).isFile() && (await stat(executable)).isFile());
const server = createServer();
await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
const port = server.address().port;
await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
const endpoint = `http://127.0.0.1:${port}`;
const deadline = AbortSignal.timeout(600_000);
let calls = 0;
const guardedFetch = async (url, options = {}) => {
  const target = new URL(url);
  assert.equal(target.origin, endpoint);
  assert.equal(target.username + target.password, '');
  if (options.method === 'POST') {
    assert.equal(target.pathname, '/v1/chat/completions');
    if (calls >= 3) throw new Error('Synthetic request limit reached.');
    calls++;
  }
  return fetch(url, { ...options, redirect: 'error', signal: options.signal ? AbortSignal.any([deadline, options.signal]) : deadline });
};
const portAdapter = createKoboldCppProcessPort({ fetchImpl: guardedFetch,
  spawnImpl: createPlatformBackgroundSpawn({ platform: process.platform, reportChildPid: true,
    resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.join(root, 'runtime', 'windows', 'hidden-console-launcher.exe') }) }) });
const backend = createKoboldCppProcessApplication({ pathApi: path,
  getInstallation: async () => ({ executablePath: executable }),
  getSettings: async () => ({ server: { host: '127.0.0.1', port }, paths: { model_file: model, model_directories: [path.dirname(model)] },
    request_parameters: { context_size: 2048 }, startup_parameters: [
      { name: 'threads', value: 4 }, { name: 'gpulayers', value: 0 }, { name: 'batchsize', value: 128 }] }),
  getModelDirectory: async () => path.dirname(model), startProcess: portAdapter.startProcess,
  ensurePortAvailable: portAdapter.ensurePortAvailable, waitUntilReady: portAdapter.waitUntilReady,
  stopProcess: portAdapter.stopProcess, writeLog: async entry => {
    if (entry.event === 'koboldcpp-start-failed') console.log(JSON.stringify({ event: entry.event,
      errorCode: entry.errorCode, startupFailure: entry.startupFailure }));
  } });
let result = { startup: false, roleResults: [], stopped: false };
try {
  const started = await backend.start();
  assert.equal(started.state, 'running');
  result.startup = true;
  const inspection = await backend.inspectRunning({ signal: deadline });
  assert.equal(inspection.state, 'running');
  result.ownership = true;
  const execute = createRoleExecutionApplication({ resolveSystemPrompt: async role => role.purpose,
    sendCompletion: createCompletionHttpAdapter({ fetchImpl: guardedFetch, timeoutMs: 180_000 }) });
  const snapshot = { goalRevision: 1, goalState: { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
    goal: { original: 'Return a short greeting.', conditions: [], constraints: [] } },
    instructions: [], evidence: [], work: [{ id: 'work:goal', criterion_id: 'goal:original', available: true }], blockers: [] };
  const role = getSessionGoalControlRoles().find(item => item.id === 'goal_evaluator');
  role.output_schema.properties.role_text = { type: 'string', minLength: 1 };
  role.output_schema.required.push('role_text');
  for (let index = 0; index < 2; index++) {
    try {
      await execute({ role, input: { snapshot, prior: {} }, config: { api_server: endpoint,
        generate_path: '/v1/chat/completions', protocol: 'koboldcpp', model_id: 'local',
        override: { max_tokens: 256, temperature: 0 }, json_retry_limit: 0, streaming_enabled: false },
        signal: deadline, validateResult: output => {
          const { role_text, ...proposal } = output;
          assert(role_text?.trim());
          validateSessionGoalControlOutput('goal_evaluator', proposal, { snapshot });
        } });
      result.roleResults.push('validated');
    } catch (error) { result.roleResults.push(error?.code ?? 'validation_failed'); }
  }
} catch (error) {
  result.failure = error?.code ?? error?.name ?? 'FAILED';
  process.exitCode = 1;
} finally {
  await backend.stop();
  result.stopped = backend.getStatus().state === 'stopped';
  result.requests = calls;
  if (!result.stopped || result.roleResults.some(status => status !== 'validated')) process.exitCode = 1;
  console.log(JSON.stringify(result));
}
