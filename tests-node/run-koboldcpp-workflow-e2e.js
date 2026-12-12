import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, lstat, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { createNodeAgentRuntime } from '../src/composition/node-agent-runtime.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createDiagnosticLogger } from '../src/platform/diagnostic-logger.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createCoreWorkflowMeasurementArtifact } from './support/core-workflow-live-measurement.js';
import { parseLiveWorkflowOptions } from './support/live-workflow-options.js';
import { satisfiesImplicitInformationAnswer } from './support/implicit-information-answer-contract.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const helpText = `KoboldCpp実モデルのNode Workflow E2E

使用法:
  node tests-node/run-koboldcpp-workflow-e2e.js --case <case-id> [options]
  node tests-node/run-koboldcpp-workflow-e2e.js --all [options]

必要な環境変数:
  ATARAXIA_KOBOLDCPP_EXECUTABLE  KoboldCpp実行ファイルの絶対パス
  ATARAXIA_KOBOLDCPP_MODEL       GGUFモデルの絶対パス

オプション:
  --benchmark-file <name>       tests/data直下のJSON（既定: core-workflow-benchmark.json）
  --case <case-id>               実行するcase ID（--allと排他）
  --all                          benchmark全caseを実行
  --repetitions <1..10>          caseごとの計測反復数
  --warmups <0..85>              caseごとの計測前warmup数
  --seed <-1..2147483647>        モデルseed
  --temperature <0..2>           生成温度
  --max-tokens <512..4096>       応答上限
  --answer-scenario <name>       arithmeticまたはmaterial_perceptionを採点`;

function parseJson(text, label) {
  try { return JSON.parse(text.replace(/^\uFEFF/u, '')); }
  catch { throw new TypeError(`${label} is not valid JSON.`); }
}

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function requireFile(filePath, label, executable = false) {
  const unavailableCode = label === 'KoboldCpp executable' ? 'MODEL_EXECUTABLE_NOT_CONFIGURED' : 'MODEL_FILE_NOT_CONFIGURED';
  if (typeof filePath !== 'string' || !filePath.trim() || !path.isAbsolute(filePath)) {
    throw Object.assign(new TypeError(`${label} must be an absolute path.`), { code: unavailableCode });
  }
  const resolved = path.resolve(filePath);
  const info = await stat(resolved);
  if (!info.isFile() || info.size < 1) throw Object.assign(new TypeError(`${label} must be a nonempty regular file.`), { code: unavailableCode });
  if (executable && process.platform !== 'win32') await access(resolved, constants.X_OK);
  return { path: resolved, size: info.size, sha256: await hashFile(resolved) };
}

function resolveBenchmarkPath(fileName) {
  if (typeof fileName !== 'string' || !fileName.trim() || path.basename(fileName) !== fileName
      || path.extname(fileName).toLowerCase() !== '.json') {
    throw new TypeError('--benchmark-file は tests/data 直下のJSONファイル名を指定してください。');
  }
  const directory = path.resolve(repositoryRoot, 'tests', 'data');
  const target = path.resolve(directory, fileName);
  const relative = path.relative(directory, target);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new TypeError('benchmark path escaped tests/data.');
  }
  return target;
}

function parseStartupParameters(raw) {
  if (raw === undefined || raw === '') return undefined;
  const value = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > 64) throw new TypeError('Startup parameters must be a JSON array with at most 64 entries.');
  return value;
}

function captureCoreRoles(response) {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') return [];
  const trimmed = content.trim().replace(/^```(?:json)?\s*/iu, '').replace(/\s*```$/u, '');
  try {
    const result = JSON.parse(trimmed);
    return Array.isArray(result?.workflow?.roles)
      ? result.workflow.roles.map((item) => typeof item?.role === 'string' ? item.role : '') : [];
  } catch { return []; }
}

function selectedWorkflowRoles(task) {
  const internal = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter']);
  return (task?.workflow?.stages ?? []).filter((stage) => !internal.has(stage.role)).map((stage) => stage.role);
}

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code)
    ? error.code : 'LIVE_WORKFLOW_FAILED';
}

function isReparsePoint(info) {
  return info.isSymbolicLink() || (typeof info.attributes === 'number' && (info.attributes & 0x400) !== 0);
}

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    const info = await lstat(child);
    if (isReparsePoint(info)) throw Object.assign(new Error('Owned workflow workspace contains a reparse point.'), { code: 'WORKSPACE_REPARSE_POINT' });
    if (info.isDirectory()) await assertNoReparseEntries(child);
  }
}

async function collectWorkspaceArtifacts(workspaceDirectory) {
  const root = await realpath(workspaceDirectory);
  const artifacts = [];
  let totalBytes = 0;
  async function visit(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const target = path.join(directory, entry.name);
      const info = await lstat(target);
      if (isReparsePoint(info)) throw Object.assign(new Error('Workspace artifact collection rejected a reparse point.'), { code: 'WORKSPACE_REPARSE_POINT' });
      if (info.isDirectory()) { await visit(target); continue; }
      if (!info.isFile()) continue;
      if (artifacts.length >= 100 || info.size > 5_000_000 || totalBytes + info.size > 5_000_000) {
        throw Object.assign(new Error('Workflow workspace artifacts exceed the evidence size limit.'), { code: 'WORKSPACE_EVIDENCE_LIMIT' });
      }
      const actual = await realpath(target);
      const relative = path.relative(root, actual);
      if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw Object.assign(new Error('Workspace artifact escaped the session workspace.'), { code: 'WORKSPACE_PATH_UNSAFE' });
      }
      const bytes = await readFile(actual);
      totalBytes += bytes.length;
      let content;
      try { content = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { content = null; }
      artifacts.push({ path: relative.split(path.sep).join('/'), sha256: createHash('sha256').update(bytes).digest('hex'),
        byte_length: bytes.length, ...(content === null ? { encoding: 'base64', content_base64: bytes.toString('base64') }
          : { encoding: 'utf-8', content }) });
    }
  }
  await visit(root);
  return artifacts.sort((left, right) => left.path.localeCompare(right.path, 'en'));
}

async function createOwnedWorkspace(temporaryRoot, ownerId) {
  const root = path.join(temporaryRoot, `ataraxia-koboldcpp-workflow-${ownerId}`);
  await mkdir(root, { recursive: false });
  const ownerPath = path.join(root, '.ataraxia-workflow-e2e-owner');
  await writeFile(ownerPath, `${ownerId}\n`, { encoding: 'utf8', flag: 'wx' });
  const actualPath = await realpath(root);
  const relative = path.relative(temporaryRoot, actualPath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw Object.assign(new Error('Owned workflow workspace escaped the temporary root.'), { code: 'WORKSPACE_PATH_UNSAFE' });
  }
  return { path: actualPath, ownerPath, ownerId, temporaryRoot };
}

async function removeOwnedWorkspace(workspace, processStopped) {
  if (!workspace || !processStopped) return false;
  const actualPath = await realpath(workspace.path);
  const relative = path.relative(workspace.temporaryRoot, actualPath);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw Object.assign(new Error('Owned workflow workspace is outside its temporary root.'), { code: 'WORKSPACE_PATH_UNSAFE' });
  }
  const owner = (await readFile(workspace.ownerPath, 'utf8')).trim();
  if (owner !== workspace.ownerId) throw Object.assign(new Error('Owned workflow workspace marker mismatch.'), { code: 'WORKSPACE_OWNER_MISMATCH' });
  await assertNoReparseEntries(actualPath);
  await rm(actualPath, { recursive: true, force: false });
  try { await lstat(actualPath); }
  catch (error) { if (error?.code === 'ENOENT') return true; throw error; }
  throw Object.assign(new Error('Owned workflow workspace still exists after cleanup.'), { code: 'WORKSPACE_CLEANUP_FAILED' });
}

async function writeArtifact(outputPath, artifact) {
  await mkdir(path.dirname(outputPath), { recursive: true });
  const temporaryPath = `${outputPath}.${randomUUID()}.tmp`;
  const handle = await import('node:fs/promises').then(({ open }) => open(temporaryPath, 'wx'));
  try {
    await handle.writeFile(`${JSON.stringify(artifact, null, 2)}\n`, 'utf8');
    await handle.sync();
  } finally { await handle.close(); }
  await rename(temporaryPath, outputPath);
}

async function createSettings({ executable, model, port, options, startupParameters }) {
  const settings = parseJson(await readFile(path.join(repositoryRoot, 'configs', 'koboldcpp-settings.json'), 'utf8'), 'KoboldCpp settings');
  settings.server.host = '127.0.0.1';
  settings.server.port = port;
  settings.server.model_id = 'ataraxia-live-workflow-e2e';
  settings.paths.install_directory = path.dirname(executable.path);
  settings.paths.model_directory = path.dirname(model.path);
  settings.paths.model_file = path.basename(model.path);
  settings.paths.executable = executable.path;
  settings.request_parameters.seed = options.seed;
  settings.request_parameters.temperature = options.temperature;
  settings.request_parameters.max_tokens = options.maxTokens;
  settings.startup_parameters = startupParameters ?? settings.startup_parameters;
  if (Array.isArray(settings.connection_profiles)) {
    for (const profile of settings.connection_profiles) {
      profile.host = '127.0.0.1';
      profile.port = port;
      profile.model_id = 'ataraxia-live-workflow-e2e';
    }
  }
  return settings;
}

async function choosePort() {
  const { createServer } = await import('node:net');
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') throw new Error('Loopback port selection failed.');
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function loadSessionsData(userDataRoot, projectName, sessionId) {
  const directory = path.join(userDataRoot, 'projects', projectName, 'sessions', sessionId);
  const metadata = parseJson(await readFile(path.join(directory, 'session.json'), 'utf8'), 'Session metadata');
  const task = parseJson(await readFile(path.join(directory, metadata.task_file), 'utf8'), 'Workflow task');
  const state = parseJson(await readFile(path.join(directory, 'state.json'), 'utf8'), 'Workflow state');
  return { task, state, workspaceDirectory: path.join(directory, 'workspace') };
}

async function atomicOutputPath(benchmarkFile, modelSha256) {
  const outputDirectory = path.join(repositoryRoot, 'runtime', 'koboldcpp', 'measurements');
  await mkdir(outputDirectory, { recursive: true });
  const fileName = `intent-measurements-${path.basename(benchmarkFile, '.json')}-${modelSha256.slice(0, 8)}-${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}.json`;
  return path.join(outputDirectory, fileName);
}

async function main() {
  const options = parseLiveWorkflowOptions(process.argv.slice(2));
  if (options.help) { console.log(helpText); return; }
  const benchmarkPath = resolveBenchmarkPath(options.benchmarkFile);
  const benchmark = parseJson(await readFile(benchmarkPath, 'utf8'), 'Intent benchmark');
  if (!Array.isArray(benchmark.cases) || benchmark.cases.length === 0) throw new TypeError('Intent benchmark has no cases.');
  const selectedCases = options.allCases ? benchmark.cases
    : benchmark.cases.filter((item) => item.id === options.caseId);
  if (!selectedCases.length || (!options.allCases && selectedCases.length !== 1)) {
    throw new TypeError(`Benchmark case was not found: ${options.caseId}`);
  }
  const executable = await requireFile(process.env.ATARAXIA_KOBOLDCPP_EXECUTABLE, 'KoboldCpp executable', true);
  const model = await requireFile(process.env.ATARAXIA_KOBOLDCPP_MODEL, 'GGUF model');
  if (path.extname(model.path).toLowerCase() !== '.gguf') {
    throw Object.assign(new TypeError('ATARAXIA_KOBOLDCPP_MODEL must point to a GGUF file.'), { code: 'MODEL_FILE_TYPE_INVALID' });
  }
  const startupParameters = parseStartupParameters(process.env.ATARAXIA_KOBOLDCPP_STARTUP_PARAMETERS_JSON);
  const ownerId = randomUUID().replaceAll('-', '');
  const temporaryRoot = await realpath(os.tmpdir());
  const workspace = await createOwnedWorkspace(temporaryRoot, ownerId);
  let userDataRoot;
  let projectName;
  let platformPaths;
  let fileSystem;
  let logger;
  let port;
  let settings;
  let settingsPath;
  let workflowSettingsPath;
  let configPath;
  let applicationConfig;
  try {
    userDataRoot = path.join(workspace.path, 'user-data', 'Ataraxia');
    projectName = `E2E-${ownerId.slice(0, 8)}`;
    platformPaths = createNodePathAdapter({ platform: process.platform });
    fileSystem = createNodeFileSystemAdapter({ platform: process.platform });
    logger = createDiagnosticLogger({ logDirectory: path.join(userDataRoot, 'logs'), pathApi: platformPaths.pathApi });
    port = await choosePort();
    settings = await createSettings({ executable, model, port, options, startupParameters });
    settingsPath = path.join(userDataRoot, 'koboldcpp-settings.json');
    workflowSettingsPath = path.join(userDataRoot, 'workflow-settings.json');
    configPath = path.join(userDataRoot, 'config.json');
    await mkdir(userDataRoot, { recursive: true });
    await writeFile(settingsPath, `${JSON.stringify(settings, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    await writeFile(workflowSettingsPath, await readFile(path.join(repositoryRoot, 'configs', 'workflow-settings.json')),
      { flag: 'wx' });
    applicationConfig = {
      api_type: 'koboldcpp', koboldcpp_settings_path: settingsPath,
      workflow_settings_path: workflowSettingsPath, agent_harness_path: path.join(repositoryRoot, 'configs', 'agent-harness.json'),
      project_name: projectName, resources_root: path.join(repositoryRoot, 'data'), resources_user: 'default-user',
      json_retry_limit: 1, context_compression: { enabled: false }, llm_input_format: 'json',
      json_pretty: true, json_indent: 2, interface_language: 'Japanese', user_output_language: 'Japanese',
    };
    await writeFile(configPath, `${JSON.stringify(applicationConfig, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    try { await removeOwnedWorkspace(workspace, true); }
    catch (cleanupError) { error.cleanupErrorCode = safeErrorCode(cleanupError); error.residualWorkspacePath = workspace.path; }
    throw error;
  }

  const processPort = createKoboldCppProcessPort();
  let processApplication;
  let runtime;
  let stopSucceeded = false;
  let workspaceCleaned = false;
  let interrupted = false;
  let failureCode = '';
  const runs = [];
  const startedAt = Date.now();
  const sendHttpCompletion = createCompletionHttpAdapter({ timeoutMs: 300_000, maxResponseBytes: 1_048_576 });
  let currentCoreCapture;
  const sendCompletion = async (config, request, context) => {
    const response = await sendHttpCompletion(config, request, context);
    const name = request.response_format?.json_schema?.name ?? '';
    if (name === 'core_response' && currentCoreCapture) currentCoreCapture.roles = captureCoreRoles(response);
    return response;
  };
  const stopOnSignal = () => {
    interrupted = true;
    void processApplication?.stop().catch(() => {});
  };

  try {
    processApplication = createKoboldCppProcessApplication({
      getInstallation: async () => ({ executablePath: executable.path }),
      getSettings: async () => settings,
      getModelDirectory: async () => path.dirname(model.path),
      startProcess: (plan) => processPort.startProcess({ ...plan, cwd: workspace.path }),
      waitUntilReady: processPort.waitUntilReady,
      stopProcess: processPort.stopProcess,
      writeLog: async (entry) => logger.write('koboldcpp-process', entry),
      pathApi: platformPaths.pathApi,
    });
    process.once('SIGINT', stopOnSignal);
    process.once('SIGTERM', stopOnSignal);
    const startup = await processApplication.start();
    if (interrupted || startup.state !== 'running') throw Object.assign(new Error('KoboldCpp startup was interrupted.'), { code: 'SMOKE_INTERRUPTED' });
    runtime = await createNodeAgentRuntime({ userDataRoot, repositoryRoot, configurationPath: configPath,
      applicationConfig, fileSystem, paths: platformPaths, logger, workflowLogger: logger,
      platform: process.platform, sendCompletion });
    await runtime.projectStore.createProject(projectName);
    const completionConfig = runtime.getCompletionConfig();
    const generationSettings = { ...completionConfig.override, protocol: completionConfig.protocol,
      endpoint: completionConfig.generate_path, context_compression: completionConfig.context_compression };
    const execute = async (item, repetition) => {
      const session = await runtime.sessionApplication.createSession(projectName, `E2E ${item.id} ${repetition}`);
      currentCoreCapture = { roles: [] };
      const started = Date.now();
      let workflow;
      let errorCode;
      try {
        workflow = await runtime.conversationWorkflowApplication({ projectName, sessionId: session.id,
          request: item.goal, config: completionConfig });
      } catch (error) {
        errorCode = safeErrorCode(error);
      }
      const elapsedMs = Date.now() - started;
      let persisted;
      try { persisted = await loadSessionsData(userDataRoot, projectName, session.id); }
      catch { persisted = { task: null, state: null }; }
      const executedRoles = Array.isArray(persisted.state?.history)
        ? persisted.state.history.map((entry) => entry.role).filter((role) => typeof role === 'string') : [];
      const roleResults = Array.isArray(persisted.state?.history)
        ? persisted.state.history.filter((entry) => entry.status === 'complete').map((entry) => ({
          role: entry.role, stage_id: entry.phase, result: entry.result,
          ...(entry.files_changed ? { files_changed: entry.files_changed } : {}),
          ...(entry.commands_run ? { commands_run: entry.commands_run } : {}),
        })) : [];
      let workspaceArtifacts = [];
      if (persisted.workspaceDirectory) {
        try { workspaceArtifacts = await collectWorkspaceArtifacts(persisted.workspaceDirectory); }
        catch (error) { errorCode ||= safeErrorCode(error); }
      }
      const responseText = typeof workflow?.response_text === 'string' ? workflow.response_text : '';
      const answerValid = options.answerScenario
        ? satisfiesImplicitInformationAnswer(responseText, options.answerScenario) : null;
      const run = { caseId: item.id, repetition, rawRoles: currentCoreCapture.roles,
        normalizedRoles: selectedWorkflowRoles(persisted.task), executedRoles,
        workflowComplete: workflow?.complete === true, responseText, answerValid, elapsedMs,
        roleResults, workspaceArtifacts,
        ...(errorCode ? { errorCode } : {}) };
      runs.push(run);
      currentCoreCapture = null;
      return run;
    };
    for (const item of selectedCases) {
      for (let warmup = 0; warmup < options.warmupCount; warmup += 1) await execute(item, -(warmup + 1));
      for (let repetition = 1; repetition <= options.repetitions; repetition += 1) await execute(item, repetition);
    }
  } catch (error) {
    failureCode = safeErrorCode(error);
  } finally {
    process.removeListener('SIGINT', stopOnSignal);
    process.removeListener('SIGTERM', stopOnSignal);
    try { await runtime?.dispose?.(); }
    catch (error) { failureCode ||= safeErrorCode(error); }
    if (processApplication) {
      try {
        const status = await processApplication.stop();
        stopSucceeded = status?.state === 'stopped' && processApplication.getStatus().state === 'stopped';
      } catch (error) { failureCode ||= safeErrorCode(error); }
    } else stopSucceeded = true;
    if (stopSucceeded) {
      try { workspaceCleaned = await removeOwnedWorkspace(workspace, true); }
      catch (error) { failureCode ||= safeErrorCode(error); }
    }
  }

  const measuredRuns = runs.filter(({ repetition }) => repetition > 0);
  let artifactPath = '';
  if (measuredRuns.length > 0) {
    const artifact = createCoreWorkflowMeasurementArtifact({
      benchmarkFile: options.benchmarkFile, benchmarkSha256: await hashFile(benchmarkPath), benchmark,
      modelName: settings.paths.model_file, modelSha256: model.sha256,
      koboldCppVersion: settings.release_tag ?? '', executableSha256: executable.sha256,
      seed: options.seed, generationSettings, warmupCount: options.warmupCount,
      createdUtc: new Date().toISOString(), elapsedMs: Date.now() - startedAt, runs: measuredRuns,
    });
    artifact.result = failureCode || !stopSucceeded || !workspaceCleaned
      || artifact.summary.successful !== artifact.summary.attempts ? 'fail' : 'pass';
    artifact.process_stopped = stopSucceeded;
    artifact.workspace_cleaned = workspaceCleaned;
    if (!workspaceCleaned) artifact.residual_workspace_path = workspace.path;
    artifactPath = await atomicOutputPath(options.benchmarkFile, model.sha256);
    await writeArtifact(artifactPath, artifact);
    console.log(JSON.stringify({ result: artifact.result, artifact_path: artifactPath,
      cases: artifact.summary.case_count, attempts: artifact.summary.attempts,
      successful: artifact.summary.successful, process_stopped: stopSucceeded,
      workspace_cleaned: workspaceCleaned, error_code: failureCode || null }));
    if (artifact.result !== 'pass') process.exitCode = 1;
  } else {
    console.error(JSON.stringify({ result: 'fail', error_code: failureCode || 'NO_MEASUREMENTS',
      process_stopped: stopSucceeded, workspace_cleaned: workspaceCleaned,
      ...(workspace && !workspaceCleaned ? { residual_workspace_path: workspace.path } : {}) }));
    process.exitCode = 1;
  }
}

try {
  await main();
} catch (error) {
  console.error(JSON.stringify({ error_code: safeErrorCode(error),
    ...(error?.cleanupErrorCode ? { cleanup_error_code: error.cleanupErrorCode } : {}),
    ...(error?.residualWorkspacePath ? { residual_workspace_path: error.residualWorkspacePath } : {}) }));
  process.exitCode = 1;
}

export { captureCoreRoles, resolveBenchmarkPath, selectedWorkflowRoles };
