import { readConfigurationSection } from './configuration-fixture.js';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { createSmokeChildRunner } from './smoke-child-runner.js';
import { createNodeAgentRuntime } from '../src/composition/node-agent-runtime.js';
import { createNodeFileSystemAdapter } from '../src/platform/node-file-system-adapter.js';
import { createNodePathAdapter } from '../src/platform/node-path-adapter.js';
import { createDiagnosticLogger } from '../src/platform/diagnostic-logger.js';
import { createSessionSnapshotStore } from '../src/application/session-snapshot-store.js';
import { createResponseCandidateSelectionApplication } from '../src/application/response-candidate-selection-application.js';
import { assertJsonSchema } from '../src/domain/json-schema-validation.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';
import { makeSyntheticEpub } from './fixtures/synthetic-epub.js';
import { makeSyntheticPdf } from './fixtures/synthetic-pdf.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ownerId = randomUUID().replaceAll('-', '');
const temporaryRoot = await realpath(os.tmpdir());
const ownedRoot = path.join(temporaryRoot, `ataraxia-node-cli-workflow-${ownerId}`);
const ownerMarkerPath = path.join(ownedRoot, '.ataraxia-node-cli-workflow-owner');
const evidenceDirectory = path.join(repositoryRoot, 'tests-node', 'evidence');
const evidencePath = path.join(evidenceDirectory,
  `node-cli-workflow-loopback-${new Date().toISOString().replaceAll(':', '-')}-${ownerId}.json`);
const entryPath = path.join(repositoryRoot, 'scripts', 'ataraxia-cli.js');
const runChild = createSmokeChildRunner({ spawnProcess: spawn });
const server = createServer();
const requests = [];
const activeChildren = new Set();
const results = {};
let port;
let serverFailure;
let failure;
let cleanupComplete = false;
let listenerClosed = false;
let commandCount = 0;
let stage = 'setup';
let testUserDataRoot;
const failureRequest = 'Please change the existing file and verify it.';
const attachmentRequest = 'Please explain the requirements in the attached documents.';
const roleLimitRequest = 'Plan a phased passkey rollout and review its security before implementation.';
const attachmentApiRequests = [];
const roleLimitApiRequests = [];
let attachmentRuntime;

function captureBounded(stream, maximumBytes = 64 * 1024) {
  let value = '';
  let bytes = 0;
  let truncated = false;
  stream.setEncoding('utf8');
  stream.on('data', (chunk) => {
    const remaining = maximumBytes - bytes;
    if (remaining > 0) {
      const portion = Buffer.from(chunk, 'utf8').subarray(0, remaining);
      value += portion.toString('utf8');
      bytes += portion.length;
    }
    if (Buffer.byteLength(chunk, 'utf8') > remaining) truncated = true;
  });
  return { get value() { return value; }, get truncated() { return truncated; } };
}

async function readRequestBody(request, maximumBytes = 1_048_576) {
  const chunks = [];
  let byteLength = 0;
  for await (const chunk of request) {
    byteLength += chunk.length;
    if (byteLength > maximumBytes) throw Object.assign(new RangeError('Synthetic request exceeded its size bound.'), { code: 'REQUEST_TOO_LARGE' });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readJsonIfPresent(filePath) {
  try { return JSON.parse(await readFile(filePath, 'utf8')); }
  catch (error) { if (error?.code === 'ENOENT') return null; throw error; }
}

function completionFor(roleId, failedTurn = false, attachmentScenario = false, roleLimitScenario = false) {
  if (roleId === 'session_namer') return { result: 'synthetic session title generated', role_text: '合成セッション名を作成しました。',
    title: '合成CLIセッション' };
  if (roleId === 'core') return failedTurn
    ? { result: 'synthetic failure workflow selected', role_text: '失敗回復確認用の実行列を選択しました。',
      clarification_questions: [],
      workflow: { roles: [{ role: 'executor', display_name: '部分変更' }, { role: 'verifier', display_name: '失敗検証' }] } }
    : roleLimitScenario
      ? { result: 'synthetic plan and security review selected', role_text: '計画とセキュリティ監査を選択しました。',
        clarification_questions: [],
        workflow: { roles: [{ role: 'planner', display_name: '計画' },
          { role: 'security_reviewer', display_name: 'セキュリティ監査' }] } }
      : { result: 'synthetic workflow selected', role_text: '合成調査を選択しました。', clarification_questions: [],
      workflow: { roles: [{ role: 'researcher', display_name: '合成調査' }] } };
  if (roleId === 'executor' && failedTurn) return { result: 'synthetic partial workspace change',
    role_text: '失敗回復用ファイルを作成しました。', status: 'completed', commands: [],
    file_changes: [{ path: 'partial.txt', action: 'create',
      base_hash: createHash('sha256').update(Buffer.alloc(0)).digest('hex'),
      operations: [{ op: 'replace', count: 0, lines: ['partial change before verifier failure'] }] }] };
  if (roleId === 'verifier' && failedTurn) return {};
  if (roleId === 'researcher' && attachmentScenario) return { result: 'attachment requirements reviewed',
    role_text: '添付した3種類の文書から受付要件を確認しました。',
    findings: ['署名済み申請書が必要です。', 'ePUBの承認ガイドとPDFの受付手順も参照しました。'],
    workspace_sources: ['review-brief.md', 'handbook.epub', 'intake-guide.pdf'], open_questions: [] };
  if (roleId === 'planner' && roleLimitScenario) return { result: 'rollout plan drafted', role_text: '段階的な導入計画を作成しました。',
    plan: 'Pilot, review, then expand.', actions: ['Run a pilot.', 'Review outcomes.'], success_criteria: ['The pilot passes review.'] };
  if (roleId === 'security_reviewer' && roleLimitScenario) return { result: 'security review completed',
    role_text: '条件と確認事項を整理しました。', risk_level: 'low', findings: [{ status: 'conditional',
      statement: 'A reused session may expose a prior account.', evidence_quote: 'review its security before implementation.',
      condition: 'If sessions survive device handoff.', likelihood_quote: '' }],
    required_actions: [{ action_type: 'verify', action: 'Verify sign-out and device handoff behavior.' }] };
  if (roleId === 'researcher') return { result: 'synthetic research completed', role_text: '合成調査を完了しました。',
    findings: ['ローカルloopback経由でCLI Workflowを実行しました。'], workspace_sources: [], open_questions: [] };
  if (roleId === 'reporter' && attachmentScenario) return { result: 'attachment workflow reported',
    role_text: '添付資料に基づく回答をまとめました。',
    response_text: '申請には承認済みの署名済みフォームを添付してください。' };
  if (roleId === 'reporter' && roleLimitScenario) return { result: 'rollout review reported', role_text: '導入計画をまとめました。',
    response_text: 'セキュリティ監査のリスクは低です。Verify sign-out and device handoff behavior.' };
  if (roleId === 'reporter') return { result: 'synthetic CLI workflow completed', role_text: 'CLI Workflowを完了しました。',
    response_text: '合成CLI Workflowの完了結果です。' };
  throw Object.assign(new Error('The CLI smoke received an unexpected work role.'), { code: 'ROLE_UNEXPECTED' });
}

function sendJson(response, value) {
  const body = JSON.stringify(value);
  response.writeHead(200, { 'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body, 'utf8') });
  response.end(body);
}

server.on('request', async (request, response) => {
  try {
    if (request.method !== 'POST' || !['/v1/chat/completions', '/api/extra/tokencount'].includes(request.url)) {
      response.writeHead(404).end();
      return;
    }
    const rawBody = await readRequestBody(request);
    const body = JSON.parse(rawBody);
    const failedTurn = rawBody.includes(failureRequest);
    const attachmentScenario = rawBody.includes(attachmentRequest);
    const roleLimitScenario = rawBody.includes(roleLimitRequest);
    const peerAddress = request.socket.remoteAddress ?? '';
    const peerIsLoopback = peerAddress === '127.0.0.1' || peerAddress === '::ffff:127.0.0.1';
    const authorizationHeaderPresent = Object.hasOwn(request.headers, 'authorization');
    if (request.url === '/api/extra/tokencount') {
      requests.push({ role_id: 'token_count', peer_is_loopback: peerIsLoopback,
        authorization_header_present: authorizationHeaderPresent, request_bytes: Buffer.byteLength(rawBody, 'utf8') });
      if (!peerIsLoopback) throw Object.assign(new Error('Token count request escaped the IPv4 loopback peer.'), { code: 'LOOPBACK_PEER_INVALID' });
      sendJson(response, { value: 1 });
      return;
    }
    const schemaName = body.response_format?.json_schema?.name;
    const roleId = typeof schemaName === 'string' ? schemaName.replace(/_response$/u, '') : '';
    const record = { role_id: roleId,
      peer_is_loopback: peerIsLoopback,
      authorization_header_present: authorizationHeaderPresent,
      response_format: body.response_format?.type ?? '', request_bytes: Buffer.byteLength(rawBody, 'utf8') };
    requests.push(record);
    if (!record.peer_is_loopback) throw Object.assign(new Error('Request escaped the IPv4 loopback peer.'), { code: 'LOOPBACK_PEER_INVALID' });
    if (record.response_format !== 'json_schema') throw Object.assign(new Error('CLI request did not require a JSON schema response.'), { code: 'SCHEMA_REQUEST_REQUIRED' });
    if (attachmentScenario) attachmentApiRequests.push({ role_id: roleId,
      request: structuredClone(body), request_bytes: Buffer.byteLength(rawBody, 'utf8') });
    if (roleLimitScenario) roleLimitApiRequests.push({ role_id: roleId,
      request: structuredClone(body), request_bytes: Buffer.byteLength(rawBody, 'utf8') });
    const completion = completionFor(roleId, failedTurn, attachmentScenario, roleLimitScenario);
    const schema = body.response_format?.json_schema?.schema;
    let schemaMatches = true;
    let schemaError = null;
    try { assertJsonSchema(completion, schema); }
    catch (error) {
      schemaMatches = false;
      schemaError = typeof error?.message === 'string' ? error.message.slice(0, 300) : error?.name ?? 'unknown';
    }
    (results.response_schema_diagnostics ??= []).push({ role_id: roleId, matches: schemaMatches,
      ...(!schemaMatches ? { required: Array.isArray(schema?.required) ? schema.required : null,
        properties: schema?.properties ? Object.keys(schema.properties).sort() : [], error: schemaError } : {}) });
    const content = JSON.stringify(completion);
    sendJson(response, { choices: [{ finish_reason: 'stop', message: { content } }] });
  } catch (error) {
    serverFailure ??= error;
    if (!response.headersSent) response.writeHead(500, { 'content-type': 'application/json; charset=utf-8', connection: 'close' });
    response.end('{"error":"synthetic local completion failed"}');
  }
});

async function assertNoReparseEntries(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    const info = await lstat(target);
    if (info.isSymbolicLink()) throw new Error('Node CLI workflow smoke cleanup refused a reparse entry.');
    if (info.isDirectory()) await assertNoReparseEntries(target);
  }
}

async function runCli(args, label, environment) {
  let stdout;
  let stderr;
  const result = await runChild(process.execPath, [entryPath, ...args], {
    cwd: repositoryRoot, env: environment, label, timeoutMs: 2_000, stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(child) {
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      stdout = captureBounded(child.stdout, label === 'Node CLI workflow' ? 5 * 1024 * 1024 : 64 * 1024);
      stderr = captureBounded(child.stderr);
    },
  });
  commandCount += 1;
  results.last_command = label;
  results.last_command_exit_code = result.code;
  results.last_command_timed_out = result.timedOut;
  results.last_command_error_code = /Ataraxia CLI failed \(([^)]+)\)/u.exec(stderr?.value ?? '')?.[1] ?? null;
  results.loopback_roles_seen = requests.map((item) => item.role_id);
  results.last_command_stderr_present = Boolean(stderr?.value?.trim());
  results.loopback_roles_seen = requests.map((item) => item.role_id);
  results.server_failure_code = serverFailure?.code ?? (serverFailure ? serverFailure.name : null);
  assert.equal(result.timedOut, false, `${label} must finish within its deadline.`);
  assert.equal(result.code, 0, `${label} process failed: ${stderr?.value ?? ''}`);
  assert.equal(stdout?.truncated, false, `${label} output exceeded the capture bound.`);
  const lines = stdout.value.trim().split(/\r?\n/u);
  assert.equal(lines.length, 1, `${label} must emit one JSON line.`);
  return { value: JSON.parse(lines[0]), elapsedMs: result.elapsedMs };
}

async function runCliExpectFailure(args, label, environment) {
  let stdout;
  let stderr;
  const result = await runChild(process.execPath, [entryPath, ...args], {
    cwd: repositoryRoot, env: environment, label, timeoutMs: 5_000, stdio: ['ignore', 'pipe', 'pipe'],
    onSpawn(child) {
      activeChildren.add(child);
      child.once('close', () => activeChildren.delete(child));
      stdout = captureBounded(child.stdout);
      stderr = captureBounded(child.stderr);
    },
  });
  commandCount += 1;
  results.last_command = label;
  results.last_command_exit_code = result.code;
  results.last_command_timed_out = result.timedOut;
  results.last_command_error_code = /Ataraxia CLI failed \(([^)]+)\)/u.exec(stderr?.value ?? '')?.[1] ?? null;
  results.last_command_stderr_present = Boolean(stderr?.value?.trim());
  assert.equal(result.timedOut, false, `${label} must finish within its deadline.`);
  assert.notEqual(result.code, 0, `${label} must fail when the Verifier response is invalid.`);
  assert.equal(stdout?.truncated, false, `${label} output exceeded the capture bound.`);
  assert.match(stderr?.value ?? '', /Ataraxia CLI failed/u, `${label} must report a workflow failure.`);
  const startupLog = await readFile(path.join(testUserDataRoot, 'logs', 'ataraxia-startup.jsonl'), 'utf8');
  const failedEvent = startupLog.split(/\r?\n/u).filter(Boolean).map((line) => JSON.parse(line))
    .filter((event) => event.event === 'node-cli-failed').at(-1);
  assert.equal(failedEvent?.error?.name, 'TypeError', 'invalid Verifier output must be recorded as a CLI failure');
  results.failed_turn_roles_seen = requests.map((item) => item.role_id);
  results.failed_turn_stderr = (stderr?.value ?? '').replaceAll(ownedRoot, '[owned-test-root]').slice(0, 800);
  return { elapsedMs: result.elapsedMs };
}

try {
  await mkdir(ownedRoot, { recursive: false });
  await writeFile(ownerMarkerPath, ownerId, { encoding: 'utf8', flag: 'wx' });
  const homeDirectory = path.join(ownedRoot, 'home');
  const localAppData = path.join(ownedRoot, 'local-app-data');
  const xdgConfigHome = path.join(ownedRoot, 'xdg-config');
  for (const directory of [homeDirectory, localAppData, xdgConfigHome]) await mkdir(directory, { recursive: false });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  assert.equal(address.address, '127.0.0.1');
  port = address.port;

  const configPath = path.join(ownedRoot, 'config.json');
  const config = JSON.parse(await readFile(path.join(repositoryRoot, 'config.json'), 'utf8'));
  config.project_name = `CliWorkflow${ownerId.slice(0, 8)}`;
  config.json_retry_limit = 0;
  config.context_compression.enabled = false;
  const settings = config.koboldcpp;
  const profile = { ...settings.connection_profiles[0], id: 'cli-workflow-loopback', name: 'Synthetic CLI loopback',
    host: '127.0.0.1', port, generate_path: '/v1/chat/completions', protocol: 'koboldcpp', model_id: 'synthetic-cli-workflow' };
  settings.connection_profiles = [profile];
  settings.active_connection_profile_id = profile.id;
  await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
  const environment = { ...process.env, HOME: homeDirectory, USERPROFILE: homeDirectory, APPDATA: localAppData,
    LOCALAPPDATA: localAppData, XDG_CONFIG_HOME: xdgConfigHome };
  const projectName = config.project_name;
  testUserDataRoot = process.platform === 'win32' ? path.join(localAppData, 'Ataraxia')
    : process.platform === 'darwin' ? path.join(homeDirectory, 'Library', 'Application Support', 'Ataraxia')
      : path.join(xdgConfigHome, 'Ataraxia');

  const created = await runCli(['new', `CLI loopback ${ownerId.slice(0, 8)}`, '--project', projectName,
    '--config', configPath], 'Node CLI new', environment);
  stage = 'workflow';
  assert.equal(created.value.project, projectName);
  assert.match(created.value.session_id, /^session-/u);
  const run = await runCli(['run', created.value.session_id, 'Please help with this.', '--project', projectName,
    '--capture-prompt-inspection', '--config', configPath], 'Node CLI workflow', environment);
  results.workflow_inspection_summary = { event_kinds: run.value.prompt_inspection?.events?.map((event) => event.event_kind) ?? [],
    text_type: typeof run.value.prompt_inspection?.text, text_length: run.value.prompt_inspection?.text?.length ?? 0 };
  results.workflow_complete = run.value.complete === true;
  results.response_text_matches = run.value.response_text === '合成CLI Workflowの完了結果です。';
  results.workflow_steps_completed = run.value.steps_completed ?? null;
  assert.equal(run.value.complete, true);
  assert.equal(run.value.response_text, '合成CLI Workflowの完了結果です。');
  assert.equal(run.value.prompt_inspection.events.some((event) => event.event_kind === 'role_input'), true);
  assert.equal(typeof run.value.prompt_inspection.text, 'string');
  assert.ok(run.value.prompt_inspection.text.length > 0);
  const explicitWorkflowEvents = (await readFile(path.join(testUserDataRoot, 'logs', 'ataraxia-startup.jsonl'), 'utf8')).trim()
    .split(/\r?\n/u).map((line) => JSON.parse(line));
  assert.equal(explicitWorkflowEvents.some((event) => event.event === 'workflow-run-started'), true);
  assert.equal(explicitWorkflowEvents.some((event) => event.event === 'workflow-role-completed'), true);
  assert.equal(explicitWorkflowEvents.some((event) => event.event === 'workflow-run-completed'), true);
  assert.equal(JSON.stringify(explicitWorkflowEvents).includes('Please help with this.'), false,
    'workflow diagnostics must not store the user request body');
  stage = 'history';
  const history = await runCli(['history', created.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI history', environment);
  assert.equal(history.value.session_id, created.value.session_id);
  assert.equal(history.value.conversation.entries.length, 2);
  assert.equal(history.value.conversation.entries[0].turn_status, 'completed');
  assert.equal(history.value.conversation.entries[1].kind, 'assistant_report');
  assert.equal(history.value.conversation.entries[1].body, run.value.response_text);

  const sessionDirectory = path.join(testUserDataRoot, 'projects', projectName, 'sessions', created.value.session_id);
  const persisted = JSON.parse(await readFile(path.join(sessionDirectory, 'conversation.json'), 'utf8'));
  assert.equal(persisted.entries[1].body, run.value.response_text);
  stage = 'step-resume';
  const stepped = await runCli(['new', `CLI stepped ${ownerId.slice(0, 8)}`, '--project', projectName,
    '--config', configPath], 'Node CLI stepped Session new', environment);
  const partialRun = await runCli(['run', stepped.value.session_id, 'Please help one step at a time.', '--steps', '1',
    '--project', projectName, '--config', configPath], 'Node CLI partial workflow', environment);
  assert.equal(partialRun.value.complete, false);
  assert.equal(partialRun.value.steps_completed, 1);
  const resumed = await runCli(['resume', stepped.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI workflow resume', environment);
  assert.equal(resumed.value.complete, true);
  assert.equal(resumed.value.response_text, '合成CLI Workflowの完了結果です。');
  const defaultWorkflowDebugLogPath = path.join(testUserDataRoot, 'logs', 'ataraxia-startup.jsonl');
  const defaultWorkflowEvents = (await readFile(defaultWorkflowDebugLogPath, 'utf8')).trim()
    .split(/\r?\n/u).map((line) => JSON.parse(line));
  assert.equal(defaultWorkflowEvents.some((event) => event.event === 'workflow-run-started'), true);
  assert.equal(defaultWorkflowEvents.some((event) => event.event === 'workflow-run-completed'), true);
  assert.equal(JSON.stringify(defaultWorkflowEvents).includes('Please help one step at a time.'), false,
    'default workflow diagnostics must not store the user request body');
  stage = 'failed-turn-recovery';
  const failedSession = await runCli(['new', `CLI failed turn ${ownerId.slice(0, 8)}`, '--project', projectName,
    '--config', configPath], 'Node CLI failed-turn Session new', environment);
  const failedSessionDirectory = path.join(testUserDataRoot, 'projects', projectName, 'sessions', failedSession.value.session_id);
  const failedSessionMetadata = JSON.parse(await readFile(path.join(failedSessionDirectory, 'session.json'), 'utf8'));
  const failedWorkspace = path.join(failedSessionDirectory, 'workspace');
  await mkdir(failedWorkspace, { recursive: true });
  const existingFile = path.join(failedWorkspace, 'existing.txt');
  const existingContent = 'before failed turn';
  await writeFile(existingFile, existingContent, { encoding: 'utf8', flag: 'wx' });
  const failedTaskPath = path.join(failedSessionDirectory, failedSessionMetadata.task_file);
  const failedStatePath = path.join(failedSessionDirectory, 'state.json');
  const baseTask = JSON.parse(await readFile(failedTaskPath, 'utf8'));
  const baseState = await readJsonIfPresent(failedStatePath);
  const failedRun = await runCliExpectFailure(['run', failedSession.value.session_id, failureRequest,
    '--project', projectName, '--config', configPath], 'Node CLI failed-turn workflow', environment);
  const workflowEvents = (await readFile(defaultWorkflowDebugLogPath, 'utf8')).trim()
    .split(/\r?\n/u).map((line) => JSON.parse(line));
  const verifierFailure = workflowEvents.filter((event) => event.event === 'workflow-role-failed'
    && event.role === 'verifier').at(-1);
  assert.equal(verifierFailure?.phase, 'Q1_Role02', 'the synthetic invalid response must fail at Verifier after Executor');
  assert.equal(verifierFailure?.error_code, 'ROLE_EXECUTION_FAILED');
  const recoveredTask = await readJsonIfPresent(failedTaskPath);
  const recoveredState = await readJsonIfPresent(failedStatePath);
  const failedHistory = await runCli(['history', failedSession.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI failed-turn history', environment);
  const failedRequests = failedHistory.value.conversation.entries.filter((entry) => entry.kind === 'user_query'
    && entry.body === failureRequest);
  assert.equal(failedRequests.length, 1);
  assert.equal(failedRequests[0].turn_status, 'failed');
  assert.deepEqual(recoveredTask, baseTask, 'failed workflow must restore the saved task definition');
  assert.deepEqual(recoveredState, baseState, 'failed workflow must restore the saved state');
  assert.equal(await readFile(existingFile, 'utf8'), existingContent, 'failed workflow must preserve pre-existing workspace data');
  await assert.rejects(readFile(path.join(failedWorkspace, 'partial.txt')), { code: 'ENOENT' });
  await assert.rejects(readFile(path.join(failedWorkspace, '.ataraxia-run-journal.json')), { code: 'ENOENT' });
  const failedRoleIds = requests.filter((item) => item.role_id !== 'token_count').slice(-3).map((item) => item.role_id);
  assert.deepEqual(failedRoleIds, ['core', 'executor', 'verifier']);
  results.failedTurnRecovery = { requestRetained: true, taskRestored: true, stateRestored: true,
    existingWorkspacePreserved: true, partialWorkspaceChangeRemoved: true, journalRemoved: true,
    rolesExecuted: failedRoleIds, failedRole: verifierFailure.role, failedPhase: verifierFailure.phase,
    failureCode: verifierFailure.error_code, elapsedMs: failedRun.elapsedMs };
  stage = 'explicit-attachments';
  const attachmentProjectName = `Attachment${ownerId.slice(0, 8)}`;
  await mkdir(testUserDataRoot, { recursive: true });
  const runtimeLogger = createDiagnosticLogger({ logDirectory: path.join(testUserDataRoot, 'logs') });
  let maxWorkflowRoles = 1;
  attachmentRuntime = await createNodeAgentRuntime({ userDataRoot: testUserDataRoot, repositoryRoot,
    configurationPath: configPath, applicationConfig: config,
    fileSystem: createNodeFileSystemAdapter({ platform: process.platform }),
    paths: createNodePathAdapter({ platform: process.platform }), logger: runtimeLogger,
    workflowLogger: runtimeLogger, platform: process.platform, getMaxWorkflowRoles: async () => maxWorkflowRoles });
  stage = 'workflow-settings-reload';
  const roleLimitProjectName = `RoleLimit${ownerId.slice(0, 8)}`;
  await attachmentRuntime.projectStore.createProject(roleLimitProjectName);
  const roleLimitSession = await attachmentRuntime.sessionApplication.createSession(roleLimitProjectName,
    'Workflow setting reload');
  await assert.rejects(attachmentRuntime.conversationWorkflowApplication({ projectName: roleLimitProjectName,
    sessionId: roleLimitSession.id, request: roleLimitRequest, config: attachmentRuntime.getCompletionConfig() }));
  assert.deepEqual(roleLimitApiRequests.map(({ role_id }) => role_id), ['session_namer', 'core'],
    'the one-role maximum must reject Core’s two-role proposal before invoking work roles');
  maxWorkflowRoles = 2;
  const reloadedWorkflow = await attachmentRuntime.conversationWorkflowApplication({ projectName: roleLimitProjectName,
    sessionId: roleLimitSession.id, request: roleLimitRequest, resume: true,
    config: attachmentRuntime.getCompletionConfig() });
  assert.equal(reloadedWorkflow.complete, true);
  assert.deepEqual(roleLimitApiRequests.map(({ role_id }) => role_id),
    ['session_namer', 'core', 'core', 'planner', 'security_reviewer', 'reporter']);
  const reloadedConversation = await attachmentRuntime.conversationApplication.getConversation(roleLimitProjectName,
    roleLimitSession.id);
  assert.equal(reloadedConversation.entries.at(-1).body, reloadedWorkflow.response_text);
  results.workflowSettingsReloaded = { rejectedAtMaximumOne: true, resumedAtMaximumTwo: true,
    actualRoles: roleLimitApiRequests.map(({ role_id }) => role_id), reporterPersisted: true };
  maxWorkflowRoles = config.workflow_settings.max_workflow_roles;
  stage = 'explicit-attachments';
  await attachmentRuntime.projectStore.createProject(attachmentProjectName);
  const attachmentSession = await attachmentRuntime.sessionApplication.createSession(attachmentProjectName,
    'Explicit attachment provenance');
  const attachmentWorkspace = path.join(testUserDataRoot, 'projects', attachmentProjectName,
    'sessions', attachmentSession.id, 'workspace');
  await mkdir(attachmentWorkspace, { recursive: true });
  const attachmentFiles = new Map([
    ['review-brief.md', Buffer.from('# Review brief\nThe signed application form is required.\nReview the approval guide.', 'utf8')],
    ['handbook.epub', makeSyntheticEpub({ chapters: { 'OPS/guide.xhtml': '<h1>Approval Guide</h1><p>ePUB chapter codeword: amber lantern.</p>' } })],
    ['intake-guide.pdf', makeSyntheticPdf(['PDF page codeword: copper bridge.'])],
  ]);
  const attachmentHashes = {};
  for (const [name, contents] of attachmentFiles) {
    await writeFile(path.join(attachmentWorkspace, name), contents, { flag: 'wx' });
    attachmentHashes[name] = createHash('sha256').update(contents).digest('hex');
  }
  const attachmentRun = await attachmentRuntime.conversationWorkflowApplication({ projectName: attachmentProjectName,
    sessionId: attachmentSession.id, request: attachmentRequest,
    config: attachmentRuntime.getCompletionConfig(), referenceAttachments: [...attachmentFiles.keys()],
    referenceAttachmentHashes: attachmentHashes });
  const attachmentRequestsChecked = attachmentApiRequests.filter(({ role_id }) => ['researcher', 'reporter'].includes(role_id));
  const actualAttachmentRoles = attachmentRequestsChecked.map(({ role_id }) => role_id);
  assert.deepEqual(actualAttachmentRoles, ['researcher', 'reporter']);
  const requestMessage = (roleId) => {
    const call = attachmentRequestsChecked.find(({ role_id }) => role_id === roleId)?.request;
    return call?.messages?.filter((message) => message.role === 'user').at(-1)?.content ?? '';
  };
  const researcherRequest = requestMessage('researcher');
  const reporterRequest = requestMessage('reporter');
  const researcherText = typeof researcherRequest === 'string' ? researcherRequest : JSON.stringify(researcherRequest);
  const reporterText = typeof reporterRequest === 'string' ? reporterRequest : JSON.stringify(reporterRequest);
  assert.match(researcherText, /signed application form is required/u);
  assert.match(researcherText, /review-brief\.md:1-3/u);
  assert.match(researcherText, new RegExp(attachmentHashes['review-brief.md'], 'u'));
  assert.match(researcherText, /is_explicit_attachment/u);
  assert.match(researcherText, /OPS\/guide\.xhtml/u);
  assert.match(researcherText, new RegExp(attachmentHashes['handbook.epub'], 'u'));
  assert.match(researcherText, /amber lantern/u);
  assert.match(researcherText, /intake-guide\.pdf:pages 1-1/u);
  assert.match(researcherText, /source_pages/u);
  assert.match(researcherText, new RegExp(attachmentHashes['intake-guide.pdf'], 'u'));
  assert.match(researcherText, /copper bridge/u);
  assert.match(reporterText, /attachment requirements reviewed/u);
  assert.equal(attachmentRun.complete, true);
  assert.equal(attachmentRun.response_text, '申請には承認済みの署名済みフォームを添付してください。');
  const attachmentConversation = await attachmentRuntime.conversationApplication.getConversation(attachmentProjectName,
    attachmentSession.id);
  assert.equal(attachmentConversation.entries.at(-1).body, attachmentRun.response_text);
  results.attachmentRequestsChecked = actualAttachmentRoles;
  results.explicitAttachmentWorkflow = { markdown: true, epub: true, pdf: true,
    requestContextVerified: true, reporterOutputPersisted: true };
  stage = 'connected-regeneration';
  const originalRequest = attachmentConversation.entries.findLast(entry => entry.kind === 'user_query');
  const originalCandidate = originalRequest.active_candidate_id;
  const requestIndex = attachmentConversation.entries.indexOf(originalRequest);
  const callsBeforeRegeneration = attachmentApiRequests.length;
  const regenerated = await attachmentRuntime.conversationWorkflowApplication({ projectName: attachmentProjectName,
    sessionId: attachmentSession.id, request: attachmentRequest, config: attachmentRuntime.getCompletionConfig(),
    regenerate: { entryIndex: requestIndex, requestId: originalRequest.entry_id, expectedBody: attachmentRequest } });
  const regeneratedRequest = regenerated.conversation.entries[requestIndex];
  assert.equal(regenerated.complete, true);
  assert.equal(regeneratedRequest.entry_id, originalRequest.entry_id);
  assert.equal(regeneratedRequest.response_candidates.length, originalRequest.response_candidates.length + 1);
  assert.notEqual(regeneratedRequest.active_candidate_id, originalCandidate);
  assert.deepEqual(attachmentApiRequests.slice(callsBeforeRegeneration).map(({ role_id }) => role_id)
    .filter(role => role !== 'token_count'), ['core', 'researcher', 'reporter'],
    '再生成は選択中候補のsnapshotを復元し、現在のCore設定に従ってworkflow全体を再実行する');
  const snapshotStore = createSessionSnapshotStore({ fileSystem: createNodeFileSystemAdapter({ platform: process.platform }),
    paths: createNodePathAdapter({ platform: process.platform }), now: () => new Date(), createId: randomUUID, hashText: hashUtf8Sha256 });
  const selection = createResponseCandidateSelectionApplication({
    getConversation: attachmentRuntime.conversationApplication.getConversation,
    resolveSessionPath: () => attachmentWorkspace.slice(0, -'workspace'.length - 1),
    restoreTurnSnapshot: snapshotStore.restoreTurnSnapshot,
    selectUncapturedCandidate: attachmentRuntime.conversationApplication.selectUncapturedCandidate,
  });
  await selection.select({ projectName: attachmentProjectName, sessionId: attachmentSession.id,
    entryIndex: requestIndex, requestId: originalRequest.entry_id, candidateId: originalCandidate });
  const selected = await attachmentRuntime.conversationApplication.getConversation(attachmentProjectName, attachmentSession.id);
  assert.equal(selected.entries[requestIndex].active_candidate_id, originalCandidate);
  await selection.select({ projectName: attachmentProjectName, sessionId: attachmentSession.id,
    entryIndex: requestIndex, requestId: originalRequest.entry_id, candidateId: regeneratedRequest.active_candidate_id });
  const selectedAgain = await attachmentRuntime.conversationApplication.getConversation(attachmentProjectName, attachmentSession.id);
  assert.equal(selectedAgain.entries[requestIndex].active_candidate_id, regeneratedRequest.active_candidate_id);
  const legacyConversation = structuredClone(selectedAgain);
  for (const entry of legacyConversation.entries) {
    delete entry.entry_id; delete entry.parent_entry_id; delete entry.turn_status;
    delete entry.response_candidates; delete entry.active_candidate_id;
  }
  await writeFile(path.join(path.dirname(attachmentWorkspace), 'conversation.json'), JSON.stringify(legacyConversation), 'utf8');
  const legacyResult = await attachmentRuntime.conversationWorkflowApplication({ projectName: attachmentProjectName,
    sessionId: attachmentSession.id, request: attachmentRequest, config: attachmentRuntime.getCompletionConfig(),
    regenerate: { entryIndex: requestIndex, requestId: null, expectedBody: attachmentRequest } });
  assert.equal(legacyResult.complete, true);
  assert.equal(typeof legacyResult.conversation.entries[requestIndex].entry_id, 'string');
  assert.equal(legacyResult.conversation.entries[requestIndex].response_candidates.length, 2);
  results.connectedRegeneration = { generated: true, switched: true };
  await attachmentRuntime.dispose();
  attachmentRuntime = undefined;
  stage = 'checkpoint';
  const checkpointName = 'CLI process checkpoint';
  const checkpointCreated = await runCli(['checkpoint-create', created.value.session_id, checkpointName,
    '--project', projectName, '--config', configPath], 'Node CLI checkpoint create', environment);
  assert.deepEqual(checkpointCreated.value.checkpoints.map(({ checkpoint_name }) => checkpoint_name), [checkpointName]);
  const checkpoints = await runCli(['checkpoints', created.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI checkpoint list', environment);
  assert.deepEqual(checkpoints.value.checkpoints.map(({ checkpoint_name }) => checkpoint_name), [checkpointName]);
  const restoredCheckpoint = await runCli(['checkpoint-restore', created.value.session_id, checkpointName,
    '--confirm', '--project', projectName, '--config', configPath], 'Node CLI checkpoint restore', environment);
  const deletedCheckpoint = await runCli(['checkpoint-delete', created.value.session_id, checkpointName,
    '--confirm', '--project', projectName, '--config', configPath], 'Node CLI checkpoint delete', environment);
  const remainingCheckpoints = await runCli(['checkpoints', created.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI checkpoints after delete', environment);
  assert.deepEqual(remainingCheckpoints.value.checkpoints, []);
  const workspacePath = path.join(sessionDirectory, 'workspace');
  const recoveryFilePath = path.join(workspacePath, 'recovery.txt');
  const recoveryBefore = Buffer.from('before synthetic CLI rollback');
  const recoveryAfter = Buffer.from('after synthetic CLI rollback');
  const sha256 = (value) => createHash('sha256').update(value).digest('hex');
  await writeFile(recoveryFilePath, recoveryAfter, { flag: 'wx' });
  const journalPath = path.join(workspacePath, '.ataraxia-run-journal.json');
  await writeFile(journalPath, JSON.stringify({ schema_version: 1, status: 'active',
    workspace_root: path.resolve(workspacePath), entries: [{ path: 'recovery.txt', before_exists: true,
      before_base64: recoveryBefore.toString('base64'), before_hash: sha256(recoveryBefore),
      after_exists: true, after_hash: sha256(recoveryAfter) }] }), { flag: 'wx' });
  stage = 'rollback';
  const rollback = await runCli(['rollback', created.value.session_id, '--project', projectName,
    '--config', configPath], 'Node CLI rollback', environment);
  results.rollback_output = rollback.value;
  assert.equal(rollback.value.status, 'rolled-back');
  assert.deepEqual(rollback.value.files_restored, ['recovery.txt']);
  assert.equal(rollback.value.journal_recovered, true);
  assert.equal(await readFile(recoveryFilePath, 'utf8'), recoveryBefore.toString('utf8'));
  await assert.rejects(readFile(journalPath), { code: 'ENOENT' });
  const startupLog = await readFile(path.join(testUserDataRoot, 'logs', 'ataraxia-startup.jsonl'), 'utf8');
  assert.match(startupLog, /"event":"node-cli-workflow-finished"/u);
  assert.equal((startupLog.match(/"event":"node-cli-checkpoint-operation"/gu) ?? []).length, 5);
  assert.match(startupLog, /"event":"node-cli-session-rollback"/u);
  assert.deepEqual(requests.filter((item) => item.role_id !== 'token_count').map((item) => item.role_id),
    ['session_namer', 'core', 'researcher', 'reporter', 'session_namer', 'core', 'researcher', 'reporter',
      'session_namer', 'core', 'executor', 'verifier', 'session_namer', 'core', 'core', 'planner',
      'security_reviewer', 'reporter', 'session_namer', 'core', 'researcher', 'reporter', 'core', 'researcher', 'reporter', 'reporter']);
  assert.equal(requests.every((item) => item.peer_is_loopback && !item.authorization_header_present), true);
  assert.equal(serverFailure, undefined);
  assert.equal(activeChildren.size, 0);
  await assertNoReparseEntries(ownedRoot);
  results.projectCreated = true;
  results.workflowCompleted = true;
  results.reporterPersisted = true;
  results.historyReadBack = true;
  results.promptInspectionReturned = true;
  results.partialWorkflowResumed = true;
  results.failedTurnRecoveryVerified = true;
  results.explicitAttachmentWorkflowVerified = true;
  results.checkpointCreatedListedRestoredDeleted = true;
  results.checkpointStateReadBack = true;
  results.rollbackCompleted = true;
  results.rollbackRestoredWorkspace = true;
  results.role_ids = requests.filter((item) => item.role_id !== 'token_count').map((item) => item.role_id);
  results.loopback_requests = requests.length;
  results.token_count_requests = requests.filter((item) => item.role_id === 'token_count').length;
  results.authorization_headers = requests.filter((item) => item.authorization_header_present).length;
  results.newElapsedMs = created.elapsedMs;
  results.workflowElapsedMs = run.elapsedMs;
  results.partialWorkflowElapsedMs = partialRun.elapsedMs;
  results.resumeElapsedMs = resumed.elapsedMs;
  results.historyElapsedMs = history.elapsedMs;
  results.checkpointOperationsElapsedMs = checkpointCreated.elapsedMs + checkpoints.elapsedMs
    + restoredCheckpoint.elapsedMs + deletedCheckpoint.elapsedMs + remainingCheckpoints.elapsedMs;
  results.rollbackElapsedMs = rollback.elapsedMs;
} catch (error) {
  failure = error;
  results.smoke_failure_message = String(error?.message ?? error).replaceAll(ownedRoot, '[owned-test-root]').slice(0, 600);
  try {
    const startupLog = await readFile(path.join(testUserDataRoot, 'logs', 'ataraxia-startup.jsonl'), 'utf8');
    const events = startupLog.split(/\r?\n/u).filter(Boolean).map((line) => JSON.parse(line));
    const failedEvent = events.filter((event) => event.event === 'node-cli-failed').at(-1);
    results.cli_failure_event_count = events.filter((event) => event.event === 'node-cli-failed').length;
    results.cli_failure_name = failedEvent?.error?.name ?? null;
    results.cli_failure_message = typeof failedEvent?.error?.message === 'string'
      ? failedEvent.error.message.replaceAll(ownedRoot, '[owned-test-root]')
        .replaceAll(repositoryRoot, '[repository-root]').slice(0, 600) : null;
    results.cli_failure_code = failedEvent?.error?.code ?? null;
    results.cli_failure_causes = failedEvent?.error?.causes ?? [];
    const stackFrames = typeof failedEvent?.error?.stack === 'string' ? failedEvent.error.stack.split(/\r?\n/u) : [];
    results.cli_failure_stack = stackFrames.slice(0, 10).map((line) => line.replaceAll(ownedRoot, '[owned-test-root]')
      .replaceAll(repositoryRoot, '[repository-root]')).join('\n').slice(0, 1600);
  } catch { /* Missing or invalid diagnostics remain an explicit missing result. */ }
} finally {
  try {
    if (attachmentRuntime) { await attachmentRuntime.dispose(); attachmentRuntime = undefined; }
    if (server.listening) {
      const closed = new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      server.closeAllConnections?.();
      await closed;
    }
    listenerClosed = !server.listening;
    let ownedRootInfo;
    try { ownedRootInfo = await lstat(ownedRoot); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
    if (ownedRootInfo) {
      const actualTemporaryRoot = await realpath(temporaryRoot);
      const actualOwnedRoot = await realpath(ownedRoot);
      const relative = path.relative(actualTemporaryRoot, actualOwnedRoot);
      const ownerInfo = await lstat(ownerMarkerPath);
      if (!ownedRootInfo.isDirectory() || ownedRootInfo.isSymbolicLink()
          || path.dirname(actualOwnedRoot) !== actualTemporaryRoot || path.isAbsolute(relative)
          || relative.startsWith(`..${path.sep}`) || !ownerInfo.isFile() || ownerInfo.isSymbolicLink()
          || await readFile(ownerMarkerPath, 'utf8') !== ownerId || activeChildren.size !== 0 || !listenerClosed) {
        throw new Error('Node CLI workflow smoke cleanup could not prove ownership, containment, or process exit.');
      }
      await assertNoReparseEntries(actualOwnedRoot);
      await rm(actualOwnedRoot, { recursive: true, force: false });
    }
    cleanupComplete = activeChildren.size === 0 && listenerClosed;
  } catch (error) {
    failure = new AggregateError([failure, error].filter(Boolean), 'Node CLI workflow smoke cleanup failed.');
  }
}

const evidence = { result: failure ? 'fail' : 'pass', generated_at: new Date().toISOString(),
  platform: process.platform, architecture: process.arch, node: process.versions.node,
  bind_address: '127.0.0.1', ephemeral_port: port ?? null, command_count: commandCount,
  ...results, listener_closed: listenerClosed, cleanup_complete: cleanupComplete,
  failure_stage: failure ? stage : null, failure_code: failure?.code ?? (failure ? failure.name : null) };
await mkdir(evidenceDirectory, { recursive: true });
await writeFile(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
console.log(JSON.stringify({ ...evidence, evidence: evidencePath }));
if (failure) {
  console.error(`Node CLI workflow loopback smoke failed at ${stage}${failure?.code ? ` (${failure.code})` : ''}.`);
  process.exitCode = 1;
}

