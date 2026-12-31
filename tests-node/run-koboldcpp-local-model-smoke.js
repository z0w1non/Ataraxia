import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { access, lstat, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile as writeBytes } from 'node:fs/promises';
import { constants } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { createRoleExecutionApplication } from '../src/application/role-execution-application.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createAudioTranscriptionHttpPort } from '../src/platform/audio-transcription-http-port.js';
import { createWorkspaceEmbeddingPort } from '../src/platform/workspace-embedding-port.js';
import { defaultModelCatalog } from '../src/application/default-model-setup.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const smokeId = randomUUID();
const paths = createNodePathAdapter().pathApi;
const startedAt = Date.now();
let processApplication;
let completionResult;
let executableSizeBytes = null;
let modelSizeBytes = null;
let failureCode = null;
let startupFailure = null;
let stopSucceeded = false;
let workspaceCleaned = false;
let smokeWorkspace = null;
let interrupted = false;
let port = null;
let startupElapsedMs = null;
let completionElapsedMs = null;
let companionResult = null;
let completionRequests = 0;
let budgetTimer;
const cancellation = new AbortController();
const events = [];

async function choosePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback port selection failed.');
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function requireRegularFile(filePath, label) {
  if (typeof filePath !== 'string' || !filePath.trim() || !paths.isAbsolute(filePath)) {
    throw Object.assign(new TypeError(`${label} must be an explicit absolute path.`), { code: 'SMOKE_PATH_REQUIRED' });
  }
  const info = await stat(filePath);
  if (!info.isFile() || info.size < 1) throw Object.assign(new TypeError(`${label} must be a nonempty regular file.`), { code: 'SMOKE_FILE_INVALID' });
  if (process.platform !== 'win32' && label === 'KoboldCpp executable') await access(filePath, constants.X_OK);
  return { path: paths.resolve(filePath), size: info.size };
}

async function createOwnedWorkspace() {
  const temporaryRoot = await realpath(tmpdir());
  const workspacePath = await mkdtemp(path.join(temporaryRoot, `ataraxia-local-model-smoke-${smokeId}-`));
  const ownerPath = paths.join(workspacePath, '.ataraxia-smoke-owner');
  smokeWorkspace = { path: workspacePath, ownerPath, temporaryRoot, smokeId, ownerCreated: false };
  await writeBytes(ownerPath, `${smokeId}\n`, { encoding: 'utf8', flag: 'wx' });
  smokeWorkspace.ownerCreated = true;
  const actualPath = await realpath(workspacePath);
  const relative = paths.relative(temporaryRoot, actualPath);
  if (!relative || relative === '..' || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative)) {
    throw Object.assign(new Error('Local model smoke workspace escaped the temporary root.'), { code: 'SMOKE_WORKSPACE_UNSAFE' });
  }
  smokeWorkspace.path = actualPath;
  return smokeWorkspace;
}

function isReparsePoint(info) {
  return info.isSymbolicLink() || (typeof info.attributes === 'number' && (info.attributes & 0x400) !== 0);
}

async function verifyNoReparsePoints(directoryPath) {
  for (const entry of await readdir(directoryPath, { withFileTypes: true })) {
    const childPath = paths.join(directoryPath, entry.name);
    const info = await lstat(childPath);
    if (isReparsePoint(info)) throw Object.assign(new Error('Local model smoke workspace contains a reparse point.'), { code: 'SMOKE_WORKSPACE_REPARSE' });
    if (info.isDirectory()) await verifyNoReparsePoints(childPath);
  }
}

async function removeOwnedWorkspace() {
  if (!smokeWorkspace || !smokeWorkspace.ownerCreated || !stopSucceeded) return false;
  const actualPath = await realpath(smokeWorkspace.path);
  const relative = paths.relative(smokeWorkspace.temporaryRoot, actualPath);
  const info = await lstat(actualPath);
  const ownerInfo = await lstat(smokeWorkspace.ownerPath);
  if (!relative || relative === '..' || relative.startsWith(`..${paths.sep}`) || paths.isAbsolute(relative)
      || !info.isDirectory() || isReparsePoint(info) || !ownerInfo.isFile() || isReparsePoint(ownerInfo)
      || (await readFile(smokeWorkspace.ownerPath, 'utf8')) !== `${smokeWorkspace.smokeId}\n`) {
    throw Object.assign(new Error('Local model smoke workspace ownership could not be verified.'), { code: 'SMOKE_WORKSPACE_OWNER_MISMATCH' });
  }
  await verifyNoReparsePoints(actualPath);
  // Windows が終了直後のハンドルを解放するまで、所有領域だけを有限回再試行する。
  await rm(actualPath, { recursive: true, force: false, maxRetries: 10, retryDelay: 200 });
  try { await lstat(actualPath); } catch (error) { if (error?.code === 'ENOENT') return true; throw error; }
  throw Object.assign(new Error('Local model smoke workspace still exists after cleanup.'), { code: 'SMOKE_WORKSPACE_CLEANUP_FAILED' });
}

function stopOnSignal() {
  interrupted = true;
  void processApplication?.stop().catch(() => {});
}

const role = {
  id: 'local_model_smoke', system_prompt: 'local_model_smoke',
  purpose: 'Verify one real local KoboldCpp completion.',
  input_schema: { type: 'object', required: ['goal', 'user_output_language', 'internal_language'],
    properties: { goal: { type: 'string' }, user_output_language: { type: 'string' }, internal_language: { type: 'string' } },
    additionalProperties: false },
  output_schema: { type: 'object', required: ['result', 'role_text'],
    properties: { result: { type: 'string', minLength: 1 }, role_text: { type: 'string', minLength: 1 } },
    additionalProperties: false },
};

try {
  const executable = await requireRegularFile(process.env.ATARAXIA_KOBOLDCPP_EXECUTABLE, 'KoboldCpp executable');
  const model = await requireRegularFile(process.env.ATARAXIA_KOBOLDCPP_MODEL, 'GGUF model');
  const budgetMs = process.env.ATARAXIA_KOBOLDCPP_BUDGET_MS === undefined ? 480_000
    : Number(process.env.ATARAXIA_KOBOLDCPP_BUDGET_MS);
  if (!Number.isSafeInteger(budgetMs) || budgetMs < 1000 || budgetMs > 480_000) throw new TypeError('Invalid smoke time budget.');
  budgetTimer = setTimeout(() => {
    cancellation.abort();
    void processApplication?.stop().catch(() => {});
  }, budgetMs);
  executableSizeBytes = executable.size;
  modelSizeBytes = model.size;
  if (paths.extname(model.path).toLowerCase() !== '.gguf') {
    throw Object.assign(new TypeError('The local model path must identify a GGUF file.'), { code: 'SMOKE_MODEL_INVALID' });
  }
  const requestedPort = process.env.ATARAXIA_KOBOLDCPP_PORT;
  port = requestedPort === undefined ? await choosePort() : Number(requestedPort);
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) {
    throw Object.assign(new TypeError('ATARAXIA_KOBOLDCPP_PORT must be an available TCP port.'), { code: 'SMOKE_PORT_INVALID' });
  }
  let startupParameters = [];
  if (process.env.ATARAXIA_KOBOLDCPP_STARTUP_PARAMETERS_JSON) {
    startupParameters = JSON.parse(process.env.ATARAXIA_KOBOLDCPP_STARTUP_PARAMETERS_JSON);
    if (!Array.isArray(startupParameters) || startupParameters.length > 64) {
      throw Object.assign(new TypeError('Startup parameters must be a JSON array of at most 64 entries.'), { code: 'SMOKE_FLAGS_INVALID' });
    }
  }
  const modelDirectory = paths.dirname(model.path);
  const testCompanions = process.env.ATARAXIA_KOBOLDCPP_COMPANION_MODELS === '1';
  const transcriptionFile = defaultModelCatalog.find((item) => item.kind === 'transcription').file;
  const embeddingFile = defaultModelCatalog.find((item) => item.kind === 'embedding').file;
  if (testCompanions) {
    await requireRegularFile(paths.join(modelDirectory, transcriptionFile), 'Whisper model');
    await requireRegularFile(paths.join(modelDirectory, embeddingFile), 'Embedding model');
  }
  // 一式実行ファイルの子プロセスも、本番と同じ Windows Job で所有確認する。
  const processPort = createKoboldCppProcessPort({ spawnImpl: createPlatformBackgroundSpawn({
    platform: process.platform, reportChildPid: true,
    resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({
      outputPath: path.join(repositoryRoot, 'runtime', 'windows', 'hidden-console-launcher.exe'),
    }),
  }) });
  processApplication = createKoboldCppProcessApplication({
    getInstallation: async () => ({ executablePath: executable.path }),
    getSettings: async () => ({
      server: { port }, paths: { model_file: model.path, model_directories: [modelDirectory], transcription_model_directories: [modelDirectory], embedding_model_directories: [modelDirectory],
        transcription_model_file: testCompanions ? paths.join(modelDirectory, transcriptionFile) : '',
        embedding_model_file: testCompanions ? paths.join(modelDirectory, embeddingFile) : '' },
      request_parameters: { context_size: 2048 }, startup_parameters: startupParameters,
    }),
    getModelDirectory: async () => modelDirectory,
    startProcess: (plan) => processPort.startProcess({ ...plan, cwd: smokeWorkspace.path }),
    waitUntilReady: processPort.waitUntilReady,
    ensurePortAvailable: processPort.ensurePortAvailable,
    stopProcess: processPort.stopProcess,
    writeLog: async (entry) => {
      events.push(entry.event);
      if (entry.event === 'koboldcpp-start-failed') startupFailure = entry.startupFailure ?? null;
    },
    pathApi: paths,
  });
  process.once('SIGINT', stopOnSignal);
  process.once('SIGTERM', stopOnSignal);
  await createOwnedWorkspace();

  const startupStartedAt = Date.now();
  if (interrupted) throw Object.assign(new Error('Local model smoke was interrupted before process startup.'), { code: 'SMOKE_INTERRUPTED' });
  const startup = await processApplication.start();
  if (interrupted || startup.state !== 'running') {
    throw Object.assign(new Error('Local model smoke was interrupted during process startup.'), { code: 'SMOKE_INTERRUPTED' });
  }
  startupElapsedMs = Date.now() - startupStartedAt;
  const sendCompletion = createCompletionHttpAdapter({ timeoutMs: 300_000, maxResponseBytes: 1_048_576 });
  const execute = createRoleExecutionApplication({
    resolveSystemPrompt: async () => 'Return a JSON object matching the provided schema. Put the exact phrase "ataraxia-local-model-smoke" in result and a short sentence in role_text.',
    sendCompletion: (...args) => {
      if (++completionRequests > 2) throw new Error('Smoke completion request budget exceeded.');
      return sendCompletion(...args);
    },
  });
  const completionStartedAt = Date.now();
  completionResult = await execute({ role, signal: cancellation.signal,
    input: { goal: 'Return result equal to ataraxia-local-model-smoke.', user_output_language: 'English', internal_language: 'English' },
    config: { api_server: `http://127.0.0.1:${port}`, generate_path: '/v1/chat/completions', protocol: 'koboldcpp',
      model_id: 'local-model-smoke', override: { max_tokens: 128, temperature: 0 }, json_retry_limit: 1,
      user_output_language: 'English' },
  });
  completionElapsedMs = Date.now() - completionStartedAt;
  assert.equal(typeof completionResult.result, 'string');
  assert.ok(completionResult.result.trim());
  assert.equal(typeof completionResult.role_text, 'string');
  assert.ok(completionResult.role_text.trim());
  if (!completionResult.result.includes('ataraxia-local-model-smoke')) {
    throw Object.assign(new Error('The local model did not return the requested smoke marker.'), { code: 'MODEL_MARKER_MISSING' });
  }
  if (testCompanions) {
    const vectors = await createWorkspaceEmbeddingPort()({
      host: '127.0.0.1', port, embedding_model_id: 'local-embedding',
    }, ['Synthetic embedding smoke test.']);
    assert.ok(vectors.length === 1 && vectors[0].length > 0);
    // 16 kHz、16 bit、モノラルの無音を生成して文字起こし経路を確認する。
    const wav = Buffer.alloc(44 + 32000);
    wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(32000, 40);
    const transcription = await createAudioTranscriptionHttpPort()({ api_server: `http://127.0.0.1:${port}` }, {
      path: 'synthetic.wav', mime_type: 'audio/wav', byte_length: wav.length, data_base64: wav.toString('base64'),
    }, { language: 'en' });
    assert.equal(typeof transcription.text, 'string');
    companionResult = { embedding_dimensions: vectors[0].length, transcription_response_valid: true };
  }
} catch (error) {
  failureCode = interrupted ? 'SMOKE_INTERRUPTED'
    : typeof error?.code === 'string' ? error.code : 'LOCAL_MODEL_SMOKE_FAILED';
} finally {
  clearTimeout(budgetTimer);
  process.removeListener('SIGINT', stopOnSignal);
  process.removeListener('SIGTERM', stopOnSignal);
  if (processApplication) {
    try {
      const status = await processApplication.stop();
      stopSucceeded = status?.state === 'stopped' && processApplication.getStatus().state === 'stopped';
      if (!stopSucceeded && !failureCode) failureCode = 'PROCESS_STOP_NOT_CONFIRMED';
    } catch (error) {
      failureCode ??= typeof error?.code === 'string' ? error.code : 'PROCESS_STOP_FAILED';
    }
  }
  if (smokeWorkspace && stopSucceeded) {
    try { workspaceCleaned = await removeOwnedWorkspace(); }
    catch (error) { failureCode ??= typeof error?.code === 'string' ? error.code : 'SMOKE_WORKSPACE_CLEANUP_FAILED'; }
  }
}

const evidence = {
  result: failureCode ? 'fail' : 'pass', smoke_id: smokeId,
  runtime: { node: process.version, platform: process.platform, arch: process.arch },
  target: { executable_size_bytes: executableSizeBytes, model_size_bytes: modelSizeBytes, port },
  startup_elapsed_ms: startupElapsedMs, completion_elapsed_ms: completionElapsedMs,
  output_schema_valid: completionResult !== undefined,
  companion_models: companionResult,
  result_nonempty: typeof completionResult?.result === 'string' && Boolean(completionResult.result.trim()),
  result_marker_returned: typeof completionResult?.result === 'string'
    && completionResult.result.includes('ataraxia-local-model-smoke'),
  role_text_nonempty: typeof completionResult?.role_text === 'string' && Boolean(completionResult.role_text.trim()),
  process_stopped: stopSucceeded, workspace_cleaned: workspaceCleaned,
  ...(smokeWorkspace && !workspaceCleaned ? { residual_workspace_path: smokeWorkspace.path } : {}),
  process_events: events, startup_failure: startupFailure, completion_requests: completionRequests,
  elapsed_ms: Date.now() - startedAt, error_code: failureCode,
};
const evidencePath = path.join(evidenceDirectory, `koboldcpp-local-model-smoke-${evidence.smoke_id}.json`);
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify(evidence));
if (failureCode) process.exitCode = 1;
