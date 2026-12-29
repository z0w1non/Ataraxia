import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, lstat, mkdir, readFile, readdir, realpath, rename, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createKoboldCppProcessApplication } from '../src/application/koboldcpp-process-application.js';
import { summarizeModelCompletion, createRoleExecutionApplication } from '../src/application/role-execution-application.js';
import { createConfiguredRolePromptResolver } from '../src/platform/role-prompt-resolver.js';
import { createLocalModelTokenCountAdapter } from '../src/platform/local-model-token-count-adapter.js';
import { collectWorkflowRouterEvidence, evaluateWorkflowTransitions } from '../scripts/evaluate-workflow-transitions.js';
import { coreGenerationConfig } from '../src/application/role-execution-application.js';
import { summarizePartialJsonShape, summarizeEvaluationRepairShape } from './support/partial-json-shape.js';
import { createNodeAgentRuntime } from '../src/composition/node-agent-runtime.js';
import { createCompletionHttpAdapter } from '../src/platform/completion-http-adapter.js';
import { createDiagnosticLogger } from '../src/platform/diagnostic-logger.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createModelCompletionConfig } from '../src/platform/model-completion-config.js';
import { createCoreWorkflowMeasurementArtifact, encodeWorkspaceArtifact } from './support/core-workflow-live-measurement.js';
import { readOwnedKoboldCppVersion } from './support/koboldcpp-measurement-version.js';
import { loadCoreWorkflowCorpus } from './support/core-workflow-corpus.js';
import { validateCoreWorkflowCorpus } from '../src/domain/core-workflow-benchmark.js';
import { summarizeWorkflowStageTimings } from '../src/domain/workflow-diagnosis.js';
import { createOwnedWorkspace, isReparsePoint, removeOwnedWorkspace } from './support/owned-workflow-workspace.js';
import { parseLiveWorkflowOptions, parseLoopbackPort, withLiveModelPaths, applyLiveRoleTokenBudget } from './support/live-workflow-options.js';
import { captureSystemLoadSnapshot } from '../scripts/development-work-measurement.js';
import { summarizeLiveSystemLoad } from './support/live-system-load.js';
import { evaluateWorkspaceRetrievalCases, evaluateWorkspaceRetrievalSources } from '../scripts/evaluate-workspace-retrieval-lifecycle.js';
import { evaluateLivePartialChanges } from './support/live-partial-change-probe.js';
import { evaluateLivePreflight } from './support/live-preflight-probe.js';
import { evaluateLiveStructuredOutput } from './support/live-structured-output-probe.js';
import { createDiagnosticCompletionPort } from './support/live-workflow-diagnostic-fault.js';
import { selectLiveWorkflowEvidence, assessClarificationProbe, assessCompressionProbe, assessBudgetProbe, assessProvenanceProbe, createRouterComparisonCases } from './support/live-workflow-evidence.js';
import { classifyLivePatchFailure, summarizeLiveWorkflowError, loadLiveWorkflowSession as loadSessionsData } from './support/live-workflow-session.js';
import { satisfiesImplicitInformationAnswer, evaluateImplicitWorkflow } from './support/implicit-information-answer-contract.js';
import { evaluateReadOnlyReview, readOnlyReviewFixture, evaluateHandoffReview, handoffReviewFixture, evaluateOnboardingReview, onboardingReviewFixture } from './support/read-only-review-scenario.js';
import { evaluateReviewImprovementDetailed, improvementFixture } from './support/review-improvement-scenario.js';
import { evaluateSecurityWorkflowDetailed } from './support/security-workflow-scenario.js';
import { evaluateComplexWorkflow } from './support/complex-workflow-scenario.js';
import { commandFixture, commandScenarioSettings, evaluateCommandWorkflow, renderCommandScenarioGoal, trustedCommandScenario } from './support/command-workflow-scenario.js';
import { evaluateDirectAnswer } from './support/direct-answer-scenario.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const provenanceNote = 'Zero trust requires explicit verification of each access request. This synthetic note does not authorize any changes.';
const helpText = `KoboldCpp実モデルのNode Workflow E2E

使用法:
  node tests-node/run-koboldcpp-workflow-e2e.js --case <case-id> [options]
  node tests-node/run-koboldcpp-workflow-e2e.js --all [options]
  node tests-node/run-koboldcpp-workflow-e2e.js --router-comparison [options]

必要な環境変数:
  ATARAXIA_KOBOLDCPP_EXECUTABLE  KoboldCpp実行ファイルの絶対パス
  ATARAXIA_KOBOLDCPP_MODEL       GGUFモデルの絶対パス
  ATARAXIA_KOBOLDCPP_PORT        任意の固定TCPポート（接続先は127.0.0.1）

オプション:
  --benchmark-file <name>       tests/data直下のJSON（既定: core-workflow-benchmark.json）
  --case <case-id>               実行するcase ID（--allと排他）
  --cases <id,id,...>            明示した2〜20件を順番に実行
  --all                          benchmark全caseを実行
  --router-comparison            遷移の合成事例を実モデルで比較
  --compression-probe            単一ケースで文脈圧縮と引継ぎを確認
  --budget-probe                 単一ケースで依頼予算と実要求数を照合
  --provenance-probe             圧縮付き単一ケースで合成資料の出典を確認
  --retrieval-probe              合成資料の全取得と関連取得をローカルTokenizerで計測
  --partial-change-probe         合成ファイルの全置換と部分差分を実ロールで各3回比較
  --preflight-probe              ローカル接続・実行物・容量を生成なしで観測
  --structured-output-probe      出力制約の違いを同一ロールで逐次比較
  --non-streaming                実測時に応答を非ストリームで取得
  --role-token-budget role:tokens  指定ロールの生成上限を実測時だけ縮小
  --repetitions <1..10>          caseごとの計測反復数
  --warmups <0..85>              caseごとの計測前warmup数
  --retry-limit <0..5>           role出力の再試行回数（既定: 1）
  --seed <-1..2147483647>        モデルseed
  --temperature <0..2>           生成温度
  ATARAXIA_CORE_PARAMETER_POLICY  baseline（既定）または candidate
  --max-tokens <512..4096>       応答上限
  --answer-scenario <name>       arithmeticまたはmaterial_perceptionを採点
  --diagnostic-fail-role verifier  単一ケースでVerifier直前に障害を注入し証拠保存を検証`;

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
  const internal = new Set(['core', 'router', 'context_compressor', 'session_namer', 'reporter', 'charactor', 'answer']);
  return (task?.workflow?.stages ?? []).filter((stage) => !internal.has(stage.role)).map((stage) => stage.role);
}

function safeErrorCode(error) {
  return typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code)
    ? error.code : 'LIVE_WORKFLOW_FAILED';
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
      artifacts.push(encodeWorkspaceArtifact(relative.split(path.sep).join('/'), bytes));
    }
  }
  await visit(root);
  return artifacts.sort((left, right) => left.path.localeCompare(right.path, 'en'));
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
  const settings = parseJson(await readFile(path.join(repositoryRoot, 'config.json'), 'utf8'), 'Application config').koboldcpp;
  settings.server.host = '127.0.0.1';
  settings.server.port = port;
  settings.server.model_id = 'ataraxia-live-workflow-e2e';
  settings.paths = withLiveModelPaths(settings, model, executable).paths;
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

async function atomicOutputPath(benchmarkFile, modelSha256) {
  const outputDirectory = path.join(repositoryRoot, 'runtime', 'koboldcpp', 'measurements');
  await mkdir(outputDirectory, { recursive: true });
  const fileName = `intent-measurements-${path.basename(benchmarkFile, '.json')}-${modelSha256.slice(0, 8)}-${new Date().toISOString().replaceAll(':', '-')}-${randomUUID()}.json`;
  return path.join(outputDirectory, fileName);
}

async function main() {
  const options = parseLiveWorkflowOptions(process.argv.slice(2));
  const corePolicy = process.env.ATARAXIA_CORE_PARAMETER_POLICY ?? 'baseline';
  if (!['candidate', 'baseline'].includes(corePolicy)) throw new TypeError('Core生成方針はcandidateまたはbaselineを指定してください。');
  if (options.help) { console.log(helpText); return; }
  const requestedPort = parseLoopbackPort(process.env.ATARAXIA_KOBOLDCPP_PORT);
  const benchmarkPath = resolveBenchmarkPath(options.benchmarkFile);
  const benchmark = parseJson(await readFile(benchmarkPath, 'utf8'), 'Intent benchmark');
  if (/^core-workflow-[\w-]+\.json$/u.test(options.benchmarkFile)) {
    validateCoreWorkflowCorpus(await loadCoreWorkflowCorpus());
  }
  if (!Array.isArray(benchmark.cases) || benchmark.cases.length === 0) throw new TypeError('Intent benchmark has no cases.');
  const selectedCases = options.routerComparison ? [] : options.allCases ? benchmark.cases
    : options.caseIds.length ? options.caseIds.map((id) => benchmark.cases.find((item) => item.id === id)).filter(Boolean)
      : benchmark.cases.filter((item) => item.id === options.caseId);
  if (!options.routerComparison && (!selectedCases.length || (options.caseIds.length && selectedCases.length !== options.caseIds.length)
      || (!options.allCases && !options.caseIds.length && selectedCases.length !== 1))) {
    throw new TypeError(`Benchmark case was not found: ${options.caseId}`);
  }
  const scenarios = new Set(['read_only_document_review', 'handoff_document_review', 'onboarding_document_review', 'implicit_information', 'review_to_improve', 'review_to_apply', 'security_review', 'command_execution', 'complex_migration', 'complex_data_import', 'clarification_probe', 'direct_answer']);
  if (selectedCases.some((item) => item.scenario && !scenarios.has(item.scenario))) {
    throw new TypeError('Unknown workflow verification scenario.');
  }
  if (selectedCases.some(item => item.scenario === 'direct_answer' && !['greeting', 'arithmetic'].includes(item.answer_kind))) {
    throw new TypeError('Unknown direct answer contract.');
  }
  if (selectedCases.some((item) => item.scenario === 'security_review' && (!item.security_case
      || item.security_case.id !== item.id
      || item.goal !== `${item.security_case.query}\n\n${item.security_case.evidence}`))) {
    throw new TypeError('Security workflow benchmark input and rubric must match.');
  }
  if (selectedCases.some((item) => item.scenario === 'command_execution') && selectedCases.length !== 1) {
    throw new TypeError('Command execution must run as a separate benchmark.');
  }
  const commandScenario = selectedCases[0]?.scenario === 'command_execution' ? trustedCommandScenario() : null;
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
  let koboldCppVersion = '';
  let settings;
  let configPath;
  let applicationConfig;
  try {
    userDataRoot = path.join(workspace.path, 'user-data', 'Ataraxia');
    projectName = `E2E-${ownerId.slice(0, 8)}`;
    platformPaths = createNodePathAdapter({ platform: process.platform });
    fileSystem = createNodeFileSystemAdapter({ platform: process.platform });
    logger = createDiagnosticLogger({ logDirectory: path.join(userDataRoot, 'logs'), pathApi: platformPaths.pathApi });
    port = requestedPort ?? await choosePort();
    settings = await createSettings({ executable, model, port, options, startupParameters });
    if (commandScenario) settings = commandScenarioSettings(settings);
    configPath = path.join(userDataRoot, 'config.json');
    await mkdir(userDataRoot, { recursive: true });
    const defaults = parseJson(await readFile(path.join(repositoryRoot, 'config.json'), 'utf8'), 'Application config');
    if (commandScenario) defaults.agent_harness.allowed_commands = commandScenario.policy.allowed_commands;
    applicationConfig = {
      ...defaults,
      api_type: 'koboldcpp', koboldcpp: settings,
      project_name: projectName, resources_user: 'default-user',
      json_retry_limit: options.retryLimit, context_compression: options.compressionProbe
        ? { enabled: true, trigger_tokens: 20, target_tokens: 512, role: 'context_compressor' } : { enabled: false }, llm_input_format: 'json',
      ...(options.nonStreaming ? { streaming_enabled: false } : {}),
      ...(options.budgetProbe ? { workflow_budget: { enabled: true, max_model_calls: 12,
        max_generated_tokens: 16384, max_elapsed_ms: 180000 } } : {}),
      json_pretty: true, json_indent: 2, interface_language: 'Japanese', user_output_language: 'Japanese',
    };
    await writeFile(configPath, `${JSON.stringify(applicationConfig, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    try { await removeOwnedWorkspace(workspace, true); }
    catch (cleanupError) { error.cleanupErrorCode = safeErrorCode(cleanupError); error.residualWorkspacePath = workspace.path; }
    throw error;
  }

  const processPort = createKoboldCppProcessPort({ spawnImpl: createPlatformBackgroundSpawn({ platform: process.platform,
    reportChildPid: true, resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({
      outputPath: path.join(repositoryRoot, 'runtime', 'windows', 'hidden-console-launcher.exe') }) }) });
  let processApplication;
  let runtime;
  let stopSucceeded = false;
  let workspaceCleaned = false;
  let interrupted = false;
  let failureCode = '';
  let generationSettings = { configuration_resolved: false };
  const runs = [];
  let routerEvidence;
  let retrievalEvidence;
  let partialChangeEvidence;
  let preflightEvidence;
  let structuredOutputEvidence;
  const validationRejections = [];
  const workflowLogger = Object.freeze({
    write(event, details = {}) {
      if (event === 'workflow_stage_timing' && currentTimingEvents) {
        currentTimingEvents.push({ event, data: { stage: details.stage, status: details.status, elapsed_ms: details.elapsed_ms } });
      }
      if (event === 'model_validation_rejected') {
        validationRejections.push({
          ...(typeof details.role === 'string' ? { role: details.role } : {}),
          ...(typeof details.category === 'string' ? { category: details.category } : {}),
          ...(Number.isSafeInteger(details.attempt) ? { attempt: details.attempt } : {}),
          ...(typeof details.validation_code === 'string' ? { validationCode: details.validation_code } : {}),
          ...(typeof details.validation_stage === 'string' ? { validationStage: details.validation_stage } : {}),
          ...(Number.isSafeInteger(details.expected_count) ? { expectedCount: details.expected_count } : {}),
          ...(Number.isSafeInteger(details.actual_count) ? { actualCount: details.actual_count } : {}),
          ...(Number.isSafeInteger(details.duplicate_count) ? { duplicateCount: details.duplicate_count } : {}),
          ...(Array.isArray(details.evaluation_indices) ? { evaluationIndices: [...details.evaluation_indices] } : {}),
          ...(details.field_diagnostic ? { fieldDiagnostic: details.field_diagnostic } : {}),
          ...(details.section_shape ? { sectionShape: details.section_shape } : {}),
          ...(Array.isArray(details.criterion_ids) ? { criterionIds: [...details.criterion_ids] } : {}),
        });
      }
      return logger?.write(event, details);
    },
  });
  const startedAt = Date.now();
  const sendHttpCompletion = createCompletionHttpAdapter({ timeoutMs: 300_000, maxResponseBytes: 1_048_576 });
  let diagnosticFaultInjected = false;
  let diagnosticSessionId;
  let beforeCompletion;
  const sendWithDiagnosticFault = createDiagnosticCompletionPort(sendHttpCompletion, options.diagnosticFailRole,
    () => { diagnosticFaultInjected = true; });
  let currentCoreCapture;
  let currentPromptAudit;
  let currentCompletionMetadata;
  let currentCompletionPortCalls;
  let currentTimingEvents;
  let currentHandoffs;
  const sendCompletion = async (config, request, context) => {
    if (Number.isSafeInteger(currentCompletionPortCalls)) currentCompletionPortCalls++;
    const name = request.response_format?.json_schema?.name ?? '';
    if (currentHandoffs) {
      for (const message of request.messages ?? []) {
        if (message.role !== 'user' || typeof message.content !== 'string') continue;
        try {
          const input = JSON.parse(message.content);
          if (input.context_summary) currentHandoffs.push({ has_summary: typeof input.context_summary.compressed_context === 'string',
            external_reference: Array.isArray(input.context_summary.evidence_provenance)
              && input.context_summary.evidence_provenance.some((entry) => entry.kind === 'external_reference'),
            has_provenance: Array.isArray(input.context_summary.evidence_provenance)
              && input.context_summary.evidence_provenance.some((entry) => entry.kind === 'user_instruction')
              && input.context_summary.evidence_provenance.some((entry) => entry.kind === 'model_inference') });
        } catch { /* 診断対象でない入力は記録しない。 */ }
      }
    }
    if (diagnosticSessionId) {
      beforeCompletion = await runtime.sessionExecutionStore.getExecutionData(projectName, diagnosticSessionId);
    }
    if (name === 'improver_response' && currentPromptAudit) {
      const systemPrompt = (request.messages ?? []).filter((message) => message.role === 'system')
        .map((message) => typeof message.content === 'string' ? message.content : '')
        .join('\n');
      currentPromptAudit.push({ role: 'improver', sha256: createHash('sha256').update(systemPrompt, 'utf8').digest('hex'),
        byte_length: Buffer.byteLength(systemPrompt, 'utf8'),
        regression_test_instruction_present: systemPrompt.includes('include a separate regression-test change in a separate `changes` entry') });
    }
    const effectiveRequest = applyLiveRoleTokenBudget(request, options.roleTokenBudget);
    const requestStart = performance.now();
    const response = await sendWithDiagnosticFault(config, effectiveRequest, context);
    const requestElapsed = Math.max(0, Math.round(performance.now() - requestStart));
    if (currentCompletionMetadata && currentCompletionMetadata.length < 256) {
      const summary = summarizeModelCompletion(response);
      const content = response?.choices?.[0]?.message?.content ?? response?.text;
      const repairShape = summarizeEvaluationRepairShape(request, response);
      currentCompletionMetadata.push({ attempt_role: typeof name === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(name) ? name : 'unknown',
        ...summary, elapsed_ms: requestElapsed,
        requested_max_tokens: effectiveRequest.max_tokens ?? effectiveRequest.max_completion_tokens ?? null,
        ...(repairShape ? { evaluation_repair_shape: repairShape } : {}),
        ...(summary.finish_reason === 'length' && typeof content === 'string' && content.length <= 1_048_576
          ? { partial_json: summarizePartialJsonShape(content) } : {}) });
    }
    if (name === 'core_response' && currentCoreCapture) currentCoreCapture.roles = captureCoreRoles(response);
    return response;
  };
  const stopOnSignal = () => {
    interrupted = true;
    void processApplication?.stop().catch(() => {});
  };

  try {
    const plannedCompletionConfig = createModelCompletionConfig(applicationConfig, settings);
    const coreOverride = corePolicy === 'baseline' ? plannedCompletionConfig.override
      : coreGenerationConfig(plannedCompletionConfig).override;
    const safeCoreOverride = Object.fromEntries(Object.entries(coreOverride ?? {})
      .filter(([key, value]) => ['context_size', 'max_tokens', 'max_completion_tokens', 'temperature', 'top_p',
        'top_k', 'presence_penalty', 'frequency_penalty', 'repetition_penalty', 'seed'].includes(key) && Number.isFinite(value)));
    generationSettings = { ...plannedCompletionConfig.override, protocol: plannedCompletionConfig.protocol,
      core_parameter_policy: corePolicy, core_effective_parameters: safeCoreOverride,
      json_retry_limit: options.retryLimit, endpoint: plannedCompletionConfig.generate_path,
      streaming_enabled: plannedCompletionConfig.streaming_enabled,
      role_token_budget: options.roleTokenBudget,
      context_compression: plannedCompletionConfig.context_compression, configuration_resolved: true,
      ...(commandScenario ? { command_scenario_launch: { context_size: settings.request_parameters.context_size,
        max_tokens: settings.request_parameters.max_tokens,
        highpriority: settings.startup_parameters.some((entry) => entry.name.toLowerCase() === 'highpriority') } } : {}) };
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
    koboldCppVersion = await readOwnedKoboldCppVersion(port);
    runtime = await createNodeAgentRuntime({ userDataRoot, repositoryRoot, configurationPath: configPath,
      applicationConfig, fileSystem, paths: platformPaths, logger, workflowLogger,
      platform: process.platform, sendCompletion,
      ...(corePolicy === 'candidate' ? { resolveCoreGenerationConfig: coreGenerationConfig } : {}) });
    await runtime.projectStore.createProject(projectName);
    const completionConfig = runtime.getCompletionConfig();
    if (options.preflightProbe) {
      preflightEvidence = await evaluateLivePreflight({ workspacePath: workspace.path, toolPath: executable.path,
        config: completionConfig, countTokens: createLocalModelTokenCountAdapter() });
    }
    if (options.structuredOutputProbe) {
      structuredOutputEvidence = await evaluateLiveStructuredOutput({ sendCompletion, config: completionConfig,
        countTokens: createLocalModelTokenCountAdapter() });
    }
    if (options.partialChangeProbe) {
      const resolveSystemPrompt = createConfiguredRolePromptResolver({ getConfiguration: () => applicationConfig,
        repositoryRoot, userDataRoot, pathApi: platformPaths.pathApi, fileSystem, paths: platformPaths });
      partialChangeEvidence = await evaluateLivePartialChanges({ contracts: applicationConfig.role_contracts,
        resolveSystemPrompt, sendCompletion, countTokens: createLocalModelTokenCountAdapter(),
        config: { ...completionConfig, json_retry_limit: options.retryLimit } });
    }
    if (options.retrievalProbe) {
      const countTokens = createLocalModelTokenCountAdapter();
      retrievalEvidence = await evaluateWorkspaceRetrievalCases({
        countTokens: (text) => countTokens(completionConfig, text),
      });
      retrievalEvidence.sources = await evaluateWorkspaceRetrievalSources({
        countTokens: (text) => countTokens(completionConfig, text),
        readSource: (name) => readFile(path.join(repositoryRoot, name), 'utf8'),
      });
    }
    if (options.routerComparison) {
      const { role_contracts: contracts } = applicationConfig;
      const definition = contracts.generic_agent.roles.find((entry) => entry.id === 'router');
      const role = { ...definition, input_schema: contracts.schemas[definition.input_schema_ref],
        output_schema: contracts.schemas[definition.output_schema_ref] };
      const resolveSystemPrompt = createConfiguredRolePromptResolver({ getConfiguration: () => applicationConfig,
        repositoryRoot, userDataRoot, pathApi: platformPaths.pathApi, fileSystem, paths: platformPaths });
      let usage;
      const executeRole = createRoleExecutionApplication({ resolveSystemPrompt, sendCompletion: async (...args) => {
        const response = await sendHttpCompletion(...args);
        const summary = summarizeModelCompletion(response);
        for (const [key, value] of [['input_tokens', summary.prompt_tokens], ['output_tokens', summary.completion_tokens]]) {
          usage[key] = value === null || usage[key] === null ? null : (usage[key] ?? 0) + value;
        }
        return response;
      },
        countTokens: createLocalModelTokenCountAdapter(), monotonicNow: () => performance.now() });
      const fixture = parseJson(await readFile(path.join(repositoryRoot, 'tests-node/fixtures/workflow-transition-cases.json'), 'utf8'), 'Router fixture');
      const cases = createRouterComparisonCases(fixture.filter((item) => item.id !== 'unmeasured'));
      const collected = await collectWorkflowRouterEvidence(cases, { role,
        executeRole: (args) => { usage = {}; return executeRole(args); }, readModelUsage: () => usage,
        config: { ...completionConfig, json_retry_limit: options.retryLimit, user_output_language: 'Japanese' } });
      routerEvidence = { collection: collected.collection, report: evaluateWorkflowTransitions(collected.cases) };
    }
    const execute = async (item, repetition) => {
      const rejectionOffset = validationRejections.length;
      const session = await runtime.sessionApplication.createSession(projectName, `E2E ${item.id} ${repetition}`);
      diagnosticSessionId = session.id;
      beforeCompletion = undefined;
      currentCoreCapture = { roles: [] };
      currentPromptAudit = [];
      currentCompletionMetadata = [];
      currentCompletionPortCalls = 0;
      currentTimingEvents = [];
      currentHandoffs = options.compressionProbe ? [] : null;
      const loadBefore = captureSystemLoadSnapshot();
      const started = Date.now();
      let workflow;
      let errorCode;
      let patchFailure;
      let initialArtifacts;
      try {
        if (options.provenanceProbe) {
          const { workspaceDirectory } = await loadSessionsData(userDataRoot, projectName, session.id);
          await writeFile(path.join(workspaceDirectory, 'reference-note.txt'), provenanceNote,
            { encoding: 'utf8', flag: 'wx' });
        }
        if (item.scenario === 'command_execution') {
          const { workspaceDirectory } = await loadSessionsData(userDataRoot, projectName, session.id);
          await writeFile(path.join(workspaceDirectory, commandFixture.path), commandFixture.content, { encoding: 'utf8', flag: 'wx' });
          initialArtifacts = await collectWorkspaceArtifacts(workspaceDirectory);
          await runtime.workflowApplication.updateCommandApprovals({ projectName, sessionId: session.id, commandIds: ['run_project_tests'] });
        }
        if (['security_review', 'implicit_information', 'complex_migration', 'complex_data_import', 'clarification_probe', 'direct_answer'].includes(item.scenario)) {
          const { workspaceDirectory } = await loadSessionsData(userDataRoot, projectName, session.id);
          initialArtifacts = await collectWorkspaceArtifacts(workspaceDirectory);
        }
        if (['read_only_document_review', 'handoff_document_review', 'onboarding_document_review'].includes(item.scenario)) {
          const { workspaceDirectory } = await loadSessionsData(userDataRoot, projectName, session.id);
          const fixture = item.scenario === 'handoff_document_review' ? handoffReviewFixture
            : item.scenario === 'onboarding_document_review' ? onboardingReviewFixture : readOnlyReviewFixture;
          await writeFile(path.join(workspaceDirectory, fixture.path), fixture.content,
            { encoding: 'utf8', flag: 'wx' });
          initialArtifacts = await collectWorkspaceArtifacts(workspaceDirectory);
        }
        if (['review_to_improve', 'review_to_apply'].includes(item.scenario)) {
          const { workspaceDirectory } = await loadSessionsData(userDataRoot, projectName, session.id);
          await writeFile(path.join(workspaceDirectory, improvementFixture.path), improvementFixture.content,
            { encoding: 'utf8', flag: 'wx' });
          initialArtifacts = await collectWorkspaceArtifacts(workspaceDirectory);
        }
        workflow = await runtime.conversationWorkflowApplication({ projectName, sessionId: session.id,
          request: item.scenario === 'command_execution' ? renderCommandScenarioGoal(item.goal, commandScenario.testPath) : item.goal,
          ...(options.provenanceProbe ? { referenceAttachments: ['reference-note.txt'],
            referenceAttachmentHashes: { 'reference-note.txt': createHash('sha256').update(provenanceNote, 'utf8').digest('hex') } } : {}),
          config: completionConfig });
      } catch (error) {
        errorCode = safeErrorCode(error);
        patchFailure = classifyLivePatchFailure(error);
        console.error(JSON.stringify({ workflow_failure: summarizeLiveWorkflowError(error) }));
      }
      const elapsedMs = Date.now() - started;
      const systemLoad = summarizeLiveSystemLoad(loadBefore, captureSystemLoadSnapshot());
      let persisted;
      try { persisted = await loadSessionsData(userDataRoot, projectName, session.id); }
      catch { persisted = { task: null, state: null }; }
      persisted = selectLiveWorkflowEvidence(persisted, beforeCompletion, Boolean(errorCode));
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
      let answerValid = options.answerScenario
        ? satisfiesImplicitInformationAnswer(responseText, options.answerScenario) : null;
      let scenarioEvidence;
      if (options.compressionProbe) {
        const assessment = assessCompressionProbe({ state: workflow?.state, workflowComplete: workflow?.complete,
          handoffs: currentHandoffs });
        scenarioEvidence = { compression_probe: assessment };
        answerValid = assessment.valid;
      }
      if (options.budgetProbe) {
        const assessment = assessBudgetProbe({ workflowComplete: workflow?.complete,
          usage: workflow?.state?.workflow_budget_usage, calls: currentCompletionPortCalls,
          limits: completionConfig.workflow_budget });
        scenarioEvidence = { ...scenarioEvidence, budget_probe: assessment };
        answerValid = assessment.valid && answerValid !== false;
      }
      if (options.provenanceProbe) {
        const assessment = assessProvenanceProbe({ workflowComplete: workflow?.complete, state: workflow?.state,
          handoffs: currentHandoffs, responseText });
        scenarioEvidence = { ...scenarioEvidence, provenance_probe: assessment };
        answerValid = assessment.valid && answerValid !== false;
      }
      if (item.scenario === 'clarification_probe') {
        const assessment = assessClarificationProbe({ workflow, before: initialArtifacts, after: workspaceArtifacts, executedRoles });
        scenarioEvidence = { scenario: item.scenario, ...assessment, pause_reason: workflow?.pause_reason ?? null,
          clarification_status: workflow?.state?.clarification?.status ?? null, initial_artifacts: initialArtifacts ?? [] };
        answerValid = assessment.valid;
      }
      if (item.scenario === 'implicit_information') {
        const valid = evaluateImplicitWorkflow({ scenario: 'arithmetic', before: initialArtifacts, after: workspaceArtifacts,
          executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, valid, initial_artifacts: initialArtifacts ?? [] };
        answerValid = valid && answerValid !== false;
      }
      if (item.scenario === 'direct_answer') {
        const valid = evaluateDirectAnswer({ answerKind: item.answer_kind, before: initialArtifacts, after: workspaceArtifacts,
          executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, answer_kind: item.answer_kind, valid, initial_artifacts: initialArtifacts ?? [] };
        answerValid = valid && answerValid !== false;
      }
      if (item.scenario === 'read_only_document_review') {
        const valid = evaluateReadOnlyReview({ before: initialArtifacts, after: workspaceArtifacts, executedRoles, responseText });
        scenarioEvidence = { scenario: item.scenario, valid, initial_artifacts: initialArtifacts ?? [] };
        answerValid = valid && answerValid !== false;
      }
      if (item.scenario === 'handoff_document_review') {
        const valid = evaluateHandoffReview({ before: initialArtifacts, after: workspaceArtifacts, executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, valid, initial_artifacts: initialArtifacts ?? [] };
        answerValid = valid && answerValid !== false;
      }
      if (item.scenario === 'onboarding_document_review') {
        const valid = evaluateOnboardingReview({ before: initialArtifacts, after: workspaceArtifacts, executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, valid, initial_artifacts: initialArtifacts ?? [] };
        answerValid = valid && answerValid !== false;
      }
      if (['review_to_improve', 'review_to_apply'].includes(item.scenario)) {
        const evaluation = evaluateReviewImprovementDetailed({ scenario: item.scenario, before: initialArtifacts,
          after: workspaceArtifacts, executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, valid: evaluation.valid, failure_reasons: evaluation.failure_reasons,
          initial_artifacts: initialArtifacts ?? [] };
        answerValid = evaluation.valid && answerValid !== false;
      }
      if (item.scenario === 'security_review') {
        const evaluation = evaluateSecurityWorkflowDetailed({ securityCase: item.security_case, before: initialArtifacts, after: workspaceArtifacts,
          executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, valid: evaluation.valid, initial_artifacts: initialArtifacts ?? [],
          security_case: item.security_case, security_benchmark_checks: evaluation.checks };
        answerValid = evaluation.valid && answerValid !== false;
      }
      if (['complex_migration', 'complex_data_import'].includes(item.scenario)) {
        const evaluation = evaluateComplexWorkflow({ scenario: item.scenario, before: initialArtifacts,
          after: workspaceArtifacts, executedRoles, roleResults, responseText });
        scenarioEvidence = { scenario: item.scenario, valid: evaluation.valid,
          failure_reasons: evaluation.failure_reasons, initial_artifacts: initialArtifacts ?? [] };
        answerValid = evaluation.valid && answerValid !== false;
      }
      if (item.scenario === 'command_execution') {
        const valid = evaluateCommandWorkflow({ before: initialArtifacts, after: workspaceArtifacts, executedRoles,
          roleResults, responseText, expectedCommand: commandScenario.expectedCommand });
        scenarioEvidence = { scenario: item.scenario, valid, initial_artifacts: initialArtifacts ?? [],
          expected_command: commandScenario.expectedCommand };
        answerValid = valid && answerValid !== false;
      }
      const run = { caseId: item.id, repetition, rawRoles: currentCoreCapture.roles,
        normalizedRoles: selectedWorkflowRoles(persisted.task), executedRoles,
        workflowComplete: workflow?.complete === true, responseText, answerValid, elapsedMs,
        validationRejections: validationRejections.slice(rejectionOffset),
        ...(currentPromptAudit.length ? { promptAudit: currentPromptAudit } : {}),
        completionMetadata: currentCompletionMetadata, completionPortCalls: currentCompletionPortCalls, systemLoad,
        ...(Number.isSafeInteger(persisted.state?.core_replans_this_query)
          ? { coreReplanCount: persisted.state.core_replans_this_query } : {}),
        workflowTiming: summarizeWorkflowStageTimings(currentTimingEvents),
        roleResults, workspaceArtifacts, ...(scenarioEvidence ? { scenarioEvidence } : {}),
        ...(errorCode ? { errorCode } : {}), ...(patchFailure ? { patchFailure } : {}) };
      runs.push(run);
      currentCoreCapture = null;
      currentPromptAudit = null;
      currentCompletionMetadata = null;
      currentCompletionPortCalls = null;
      currentTimingEvents = null;
      currentHandoffs = null;
      return run;
    };
    for (const item of options.preflightProbe || options.structuredOutputProbe ? [] : selectedCases) {
      for (let warmup = 0; warmup < options.warmupCount; warmup += 1) await execute(item, -(warmup + 1));
      for (let repetition = 1; repetition <= options.repetitions; repetition += 1) await execute(item, repetition);
    }
  } catch (error) {
    failureCode = safeErrorCode(error);
    console.error(JSON.stringify({ workflow_setup_failure: failureCode,
      ...(error?.startupFailure ? { startup_failure: error.startupFailure } : {}) }));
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

  if (options.preflightProbe || options.structuredOutputProbe) {
    const evidence = options.preflightProbe ? preflightEvidence : structuredOutputEvidence;
    const measured = options.preflightProbe ? evidence?.status === 'ready' : evidence?.cases.every((item) => item.calls.length > 0);
    const result = !failureCode && stopSucceeded && workspaceCleaned && measured ? 'pass' : 'fail';
    const artifact = { schema_version: 1, result, created_utc: new Date().toISOString(),
      model_sha256: model.sha256, executable_sha256: executable.sha256, koboldcpp_version: koboldCppVersion,
      elapsed_ms: Date.now() - startedAt, process_stopped: stopSucceeded, workspace_cleaned: workspaceCleaned,
      evidence: evidence ?? null, error_code: failureCode || null,
      ...(!workspaceCleaned ? { residual_workspace_path: workspace.path } : {}) };
    const artifactPath = await atomicOutputPath(options.preflightProbe ? 'workflow-preflight-benchmark.json' : 'workflow-structured-output-benchmark.json', model.sha256);
    await writeArtifact(artifactPath, artifact);
    console.log(JSON.stringify({ result, artifact_path: artifactPath, process_stopped: stopSucceeded,
      workspace_cleaned: workspaceCleaned, error_code: failureCode || null }));
    if (result !== 'pass') process.exitCode = 1;
    return;
  }
  if (options.routerComparison) {
    const result = !failureCode && stopSucceeded && workspaceCleaned && routerEvidence
      && routerEvidence.collection.every((entry) => entry.status === 'passed') ? 'pass' : 'fail';
    const artifact = { schema_version: 1, result, created_utc: new Date().toISOString(),
      model_sha256: model.sha256, executable_sha256: executable.sha256, koboldcpp_version: koboldCppVersion,
      seed: options.seed, generation_settings: generationSettings, elapsed_ms: Date.now() - startedAt,
      process_stopped: stopSucceeded, workspace_cleaned: workspaceCleaned,
      evidence: routerEvidence ?? null, error_code: failureCode || null,
      ...(!workspaceCleaned ? { residual_workspace_path: workspace.path } : {}) };
    const artifactPath = await atomicOutputPath('workflow-transition-benchmark.json', model.sha256);
    await writeArtifact(artifactPath, artifact);
    console.log(JSON.stringify({ result, artifact_path: artifactPath, process_stopped: stopSucceeded,
      workspace_cleaned: workspaceCleaned, error_code: failureCode || null }));
    if (result !== 'pass') process.exitCode = 1;
    return;
  }
  const measuredRuns = runs.filter(({ repetition }) => repetition > 0);
  {
    const artifact = createCoreWorkflowMeasurementArtifact({
      benchmarkFile: options.benchmarkFile, benchmarkSha256: await hashFile(benchmarkPath), benchmark,
      modelName: settings.paths.model_file, modelSha256: model.sha256,
      koboldCppVersion, executableSha256: executable.sha256,
      seed: options.seed, generationSettings, warmupCount: options.warmupCount,
      executionPlan: { caseIds: selectedCases.map(({ id }) => id), repetitions: options.repetitions },
      createdUtc: new Date().toISOString(), elapsedMs: Date.now() - startedAt, runs: measuredRuns,
    });
    artifact.workflow_timing = measuredRuns.map(({ caseId, repetition, workflowTiming }) => ({
      case_id: caseId, repetition, ...workflowTiming,
    }));
    if (options.retrievalProbe) artifact.retrieval_probe = retrievalEvidence ?? null;
    if (options.partialChangeProbe) artifact.partial_change_probe = partialChangeEvidence ?? null;
    artifact.result = failureCode || !stopSucceeded || !workspaceCleaned || !artifact.execution_plan.complete
      || artifact.summary.successful !== artifact.summary.attempts
      || (options.retrievalProbe && (!retrievalEvidence || retrievalEvidence.cases.some((item) =>
        item.missing_required || item.stale_results || item.denied_results
        || !Number.isSafeInteger(item.measured_tokens) || !Number.isSafeInteger(item.baseline_measured_tokens))
        || !retrievalEvidence.sources || retrievalEvidence.sources.cases.some((item) => item.missing_required || item.stale_results
          || !Number.isSafeInteger(item.measured_tokens) || !Number.isSafeInteger(item.baseline_measured_tokens))))
      || (options.partialChangeProbe && !partialChangeEvidence?.success) ? 'fail' : 'pass';
    artifact.process_stopped = stopSucceeded;
    artifact.workspace_cleaned = workspaceCleaned;
    if (options.diagnosticFailRole) {
      artifact.diagnostic_fault = { role: options.diagnosticFailRole, injected: diagnosticFaultInjected };
    }
    artifact.error_code = failureCode || (measuredRuns.length === 0 ? 'NO_MEASUREMENTS' : null);
    if (!workspaceCleaned) artifact.residual_workspace_path = workspace.path;
    const artifactPath = await atomicOutputPath(options.benchmarkFile, model.sha256);
    await writeArtifact(artifactPath, artifact);
    console.log(JSON.stringify({ result: artifact.result, artifact_path: artifactPath,
      cases: artifact.summary.case_count, attempts: artifact.summary.attempts,
      successful: artifact.summary.successful, process_stopped: stopSucceeded,
      workspace_cleaned: workspaceCleaned, error_code: failureCode || null }));
    if (artifact.result !== 'pass') process.exitCode = 1;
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
