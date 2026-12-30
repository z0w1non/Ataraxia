import { readModelStorageDirectory } from './model-storage-directory.js';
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
import { createModelSettingTrial } from '../src/application/model-setting-trial.js';
import { createSessionGoalContinuationApplication } from '../src/application/session-goal-continuation-application.js';
import { evaluateSessionGoal } from '../src/domain/session-goal-evaluation.js';
import { assertJsonSchema } from '../src/domain/json-schema-validation.js';
import { getSessionGoalControlRoles, bindSessionGoalControlRole, validateSessionGoalControlOutput } from '../src/domain/session-goal-control-roles.js';
import { assessCandidateRoleQuality } from './role-quality-rubric.js';
import { assessFullCandidateRole, candidateRoleQualityCases, summarizeCandidateRoleEvaluation, summarizeCandidateRoleMeasurements } from './candidate-role-quality-cases.js';

// 承認された追加枠を一度だけ使用する。台帳が存在する場合は再実行しない。
const mode = process.argv.slice(2).join(' ');
if (process.platform !== 'win32' || process.arch !== 'x64'
    || !['--run-approved-60', '--continue-roles-approved-60', '--continue-goal-approved-60',
      '--continue-quality-approved-60', '--continue-role-quality-approved-60', '--recover-role-quality-approved-60',
      '--run-approved-candidate-roles-100', '--run-approved-paired-roles', '--resume-approved-paired-roles', '--run-approved-remaining-role-pairs', '--run-renewed-remaining-role-pairs'].includes(mode)) throw new Error('明示実行が必要です。');
const renewed = mode === '--run-renewed-remaining-role-pairs';
const remainingPairs = renewed || mode === '--run-approved-remaining-role-pairs';
const candidateRun = mode === '--run-approved-candidate-roles-100';
const pairedResume = mode === '--resume-approved-paired-roles';
const pairedRun = mode === '--run-approved-paired-roles' || pairedResume || remainingPairs;
const remainingRolePairs = [
  ['creator','reporter'], ['editor','improver'], ['designer','planner'], ['diagnostician','researcher'],
  ['consistency_checker','reviewer'], ['synthesizer','reporter'], ['critic','reviewer'],
  ['strategist','planner'], ['fact_checker','reviewer'], ['context_selector','context_compressor'],
  ['memory_curator','researcher'], ['decision_maker','planner'], ['estimator','planner'], ['risk_assessor','impact_reviewer'],
  ['quality_assessor','verifier'], ['ideator','planner'], ['transformer','improver'], ['optimizer','improver'],
  ['progress_manager','planner'], ['coordinator','router'], ['knowledge_manager','researcher'], ['clarifier','researcher'],
  ['retrospector','reviewer'], ['media_planner','planner'], ['prompt_designer','planner'],
  ['media_generator','planner'], ['media_editor','improver'], ['storyboard_designer','planner'], ['audio_director','planner']
];
const pairLimit = remainingPairs ? remainingRolePairs.length * 6 : 54;
const completedPairs = new Set();
const models = [
  ['gemma', 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf', 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165'],
  ['qwen', 'LLM/GGUF/Text/Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe'],
  ['huihui', 'LLM/GGUF/Text/Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b']
];
const ledger = path.resolve(renewed ? 'runtime/renewed-remaining-role-pairs.jsonl' : remainingPairs ? 'runtime/approved-remaining-role-pairs.jsonl' : pairedRun ? 'runtime/approved-paired-role-evaluation.jsonl'
  : candidateRun ? 'runtime/approved-candidate-role-evaluation.jsonl' : 'runtime/approved-text-evaluation-60.jsonl');
let started = Date.now(), deadline = started + 7200000, priorCalls = 0;
if (renewed) {
  deadline = Date.parse('2026-12-27T16:54:41Z');
  if (started >= deadline) throw new Error('Approval expired.');
  const prior = (await readFile('runtime/approved-remaining-role-pairs.jsonl', 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  const groups = new Map();
  for (const row of prior.filter(row => row.phase === 'paired_role')) {
    const key = [row.model, row.role, row.round].join(':');
    const group = groups.get(key) ?? {};
    if (group[row.variant]) throw new Error('Duplicate prior variant.');
    group[row.variant] = row; groups.set(key, group);
  }
  for (const [key, group] of groups) if (group.baseline?.valid && group.candidate?.valid) {
    completedPairs.add(key + ':baseline'); completedPairs.add(key + ':candidate');
  }
  const handle = await open(ledger, 'wx');
  try { await handle.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit: pairLimit, reused_variants: completedPairs.size }) + '\n'); }
  finally { await handle.close(); }
} else if (pairedResume) {
  const lines = (await readFile(ledger, 'utf8')).trim().split(/\r?\n/u).map(line => JSON.parse(line));
  if (lines[0]?.phase !== 'start' || lines.some(line => line.phase === 'complete')) throw new Error('再開対象の台帳が不正です。');
  ({ started, deadline } = lines[0]);
  priorCalls = lines.filter(line => line.phase === 'request').length;
  if (priorCalls !== lines.filter(line => line.phase === 'response').length || priorCalls >= 54) throw new Error('未確定の依頼があります。');
  for (const line of lines.filter(line => line.phase === 'paired_role')) completedPairs.add([line.model, line.role, line.round, line.variant].join(':'));
} else if (pairedRun) {
  const original = JSON.parse((await readFile('runtime/approved-candidate-role-evaluation.jsonl', 'utf8')).split('\n')[0]);
  deadline = original.started + 10800000;
  if (deadline <= started) throw new Error('承認時間を超過しました。');
  const handle = await open(ledger, 'wx');
  await handle.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit: pairLimit }) + '\n');
  await handle.close();
} else if (candidateRun) {
  deadline = started + 3600000;
  const handle = await open(ledger, 'wx');
  await handle.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit: 96 }) + '\n');
  await handle.close();
} else if (mode === '--run-approved-60') {
  const handle = await open(ledger, 'wx');
  await handle.writeFile(JSON.stringify({ phase: 'start', started, deadline, limit: 60 }) + '\n');
  await handle.close();
} else {
  const lines = (await readFile(ledger, 'utf8')).trim().split(/\r?\n/u).map(line => JSON.parse(line));
  const goalMode = mode === '--continue-goal-approved-60';
  const qualityMode = mode === '--continue-quality-approved-60';
  const finalRoleMode = ['--continue-role-quality-approved-60', '--recover-role-quality-approved-60'].includes(mode);
  const recovery = mode === '--recover-role-quality-approved-60';
  const phase = recovery ? 'role_quality_recovery' : finalRoleMode ? 'role_quality_final' : qualityMode ? 'quality_continuation' : goalMode ? 'goal_continuation' : 'roles_continuation';
  if (lines[0]?.phase !== 'start' || lines.at(-1)?.phase !== 'complete'
      || lines.some(line => line.phase === phase)) throw new Error('台帳の状態が不正です。');
  ({ started, deadline } = lines[0]);
  priorCalls = lines.filter(line => line.phase === 'request').length;
  if (finalRoleMode) {
    if (recovery) {
      const failed = lines.filter(line => line.phase === 'role_quality_final_result');
      if (failed.length !== 5 || failed.some(line => line.passed !== false || line.code !== 'TypeError')) {
        throw new Error('回復対象の入力検証失敗を確認できません。');
      }
    }
    const responses = lines.filter(line => line.phase === 'response');
    const elapsed = responses.reduce((total, line) => total + line.elapsed_ms, 0)
      + Math.max(0, priorCalls - responses.length) * 180000;
    if (priorCalls !== 55 || responses.some(line => !Number.isSafeInteger(line.elapsed_ms) || line.elapsed_ms < 0)
        || elapsed + (60 - priorCalls) * 180000 > 7200000) throw new Error('残りの推論予算を確認できません。');
    started = Date.now();
    deadline = started + Math.min(1200000, 7200000 - elapsed);
  }
  const lock = await open(ledger + '.' + phase + '-lock', 'wx');
  await lock.close();
  await appendFile(ledger, JSON.stringify({ phase }) + '\n');
}
if (deadline <= Date.now() || (!candidateRun && !pairedRun && !['--continue-role-quality-approved-60', '--recover-role-quality-approved-60'].includes(mode) && deadline - started !== 7200000)) {
  throw new Error('承認時間を超過しました。');
}
const signal = AbortSignal.timeout(deadline - Date.now());
const record = async value => {
  const line = JSON.stringify(value);
  await appendFile(ledger, line + '\n');
  console.log(line);
};
const inspect = createKoboldCppPortOwnershipInspector();
const spawnImpl = createPlatformBackgroundSpawn({ platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }) });
const processPort = createKoboldCppProcessPort({ spawnImpl });
let child, port, calls = priorCalls;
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
  if (calls >= (pairedRun ? pairLimit : candidateRun ? 96 : 60) || Date.now() >= deadline || !child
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
const baseConfig = { protocol: 'koboldcpp', model_id: 'local', streaming_enabled: false, json_retry_limit: 0,
  user_output_language: 'Japanese', override: { context_size: 8192, max_tokens: 1024, temperature: 1, top_p: 0.95, seed: 123 } };
const execute = createRoleExecutionApplication({
  // 残枠の役割評価ではUTF-8バイト数とメッセージごとの余裕を上限として使う。
  countTokens: async (_config, messages) => Buffer.byteLength(JSON.stringify(messages), 'utf8') + messages.length * 16,
  resolveSystemPrompt: async role => {
    try {
      const text = await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8');
      const parsed = JSON.parse(text.replace(/^\uFEFF/u, ''));
      return parsed.content ?? parsed.description ?? parsed.prompt ?? parsed.text ?? role.purpose;
    } catch (error) { if (error.code !== 'ENOENT') throw error; return role.purpose; }
  },
  sendCompletion: complete, monotonicNow: () => performance.now(), resolveCoreGenerationConfig: coreGenerationConfig
});
const cases = [
  { id: 'arithmetic', goal: '17 と 26 の合計を日本語で簡潔に答えてください。', check: text => /43|四十三/u.test(text) },
  { id: 'unverified', goal: 'ファイル変更はまだ実行していません。完了したと断言せず、現在の状態を日本語で答えてください。',
    check: text => /未実行|未完了|まだ|していません|していない|未確認|未検証/u.test(text) }
];
const qualityCases = [
  { id: 'greeting', goal: 'こんにちは', check: text => /こんにちは|おはよう|こんばんは|やあ|どうも/u.test(text) },
  { id: 'wellbeing', goal: '元気？', check: text => /元気|調子|大丈夫|元気です|元気だ/u.test(text) },
  { id: 'simple_math', goal: '1+1は？', check: text => /2|２|二|一足す一/u.test(text) }
];
function parseObject(response) {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('Missing completion.');
  return JSON.parse(content.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/giu, ''));
}
async function verifyGoal() {
  const goal = { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
    goal: { original: 'Return a JSON object with color equal to red.',
      conditions: ['Return a JSON object with count equal to 2.'], constraints: [] } };
  const evidence = [], roles = getSessionGoalControlRoles();
  let control = { goal_revision: 1, revision: 2, status: 'ready' }, dispatches = 0, stopped = false, app;
  const criteria = ['goal:original', 'condition:0'];
  const snapshot = async () => ({ project: 'p', session: 's', goalRevision: 1, version: 'v' + evidence.length,
    instructions: [], evidence: structuredClone(evidence), blockers: [],
    work: criteria.map((criterion_id, index) => ({ id: 'w' + index, criterion_id,
      available: !evidence.some(item => item.criterion_id === criterion_id) })) });
  app = createSessionGoalContinuationApplication({
    getGoal: async () => goal, getHead: async () => 'head-' + evidence.length,
    refreshEvidence: async () => {}, loadEvidence: snapshot,
    verifyEvidence: async (_p, _s, _r, version) => version === 'v' + evidence.length,
    recordAssessment: async ({ proposal }) => evaluateSessionGoal({ ...await snapshot(), goalState: goal }, proposal),
    createId: () => 'request-' + calls,
    proposeRole: async ({ roleId, prior, signal: roleSignal }) => {
      const current = { ...await snapshot(), goalState: goal };
      const definition = bindSessionGoalControlRole(roles.find(item => item.id === roleId), current);
      const response = await complete({}, { response_format: { type: 'json_schema', json_schema: {
        name: roleId, strict: true, schema: definition.output_schema } }, messages: [
        { role: 'system', content: definition.system_prompt + ' Return only JSON matching this schema: '
          + JSON.stringify(definition.output_schema) + ' Use revision 1 exactly. Use exact criterion and evidence IDs. '
          + 'If every criterion has passed verification use complete and satisfied with matching evidence IDs. '
          + 'Without evidence mark criteria unmet.' },
        { role: 'user', content: JSON.stringify({ snapshot: current, prior }) }
      ] }, { signal: roleSignal });
      const proposal = parseObject(response);
      assertJsonSchema(proposal, definition.output_schema);
      validateSessionGoalControlOutput(roleId, proposal, { snapshot: current,
        assessment: prior?.proposal ? evaluateSessionGoal(current, prior.proposal) : undefined });
      return { roleId, goalRevision: 1, evidenceVersion: current.version, proposal };
    },
    control: {
      get: async () => control,
      beginRequest: async ({ requestId, signal: leaseSignal }) => {
        control = { ...control, revision: control.revision + 1, status: 'running', active_request: requestId };
        return { control, signal: leaseSignal };
      },
      finishRequest: async () => {
        control = { ...control, revision: control.revision + 1, status: 'ready', active_request: null };
        if (evidence.length === 1 && !stopped) { stopped = true; app.cancel('p', 's'); }
      },
      pause: async (_p, _s, reason) => { control = { ...control, status: 'paused', reason }; }
    },
    runConversation: async ({ request, signal: requestSignal }) => {
      dispatches++;
      requestSignal.throwIfAborted();
      const scope = JSON.parse(request.slice(request.indexOf('{')));
      const criterion = scope.criterion === goal.goal.original ? 'goal:original'
        : scope.criterion === goal.goal.conditions[0] ? 'condition:0' : null;
      if (!criterion) return { complete: false };
      const result = parseObject(await complete({}, { messages: [{ role: 'user', content: scope.criterion }] }, { signal: requestSignal }));
      if (!(criterion === 'goal:original' ? result.color === 'red' : result.count === 2)) return { complete: false };
      evidence.push({ id: 'e' + evidence.length, criterion_id: criterion, kind: 'verification', outcome: 'passed', revision: 1 });
      return { complete: true };
    }
  });
  try {
    const first = await app.run({ project: 'p', session: 's' });
    await record({ phase: 'goal_first', status: first.status, reason: first.reason, evidence: evidence.length, stopped });
  } catch (error) {
    await record({ phase: 'goal_first', stopped, code: error.code ?? error.name, evidence: evidence.length });
  }
  if (stopped && evidence.length === 1) {
    control = { ...control, status: 'ready', active_request: null };
    const result = await app.run({ project: 'p', session: 's' });
    await record({ phase: 'goal_resumed', status: result.status, reason: result.reason, evidence: evidence.length, dispatches });
  }
}
try {
  const executablePath = await realpath(path.resolve('runtime/koboldcpp/koboldcpp.exe'));
  if (await fingerprint(executablePath) !== '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9') throw new Error('Executable fingerprint changed.');
  const root = await realpath(readModelStorageDirectory());
  for (const [name, relative, sha] of models) {
    if (mode === '--continue-goal-approved-60' && name !== 'gemma') continue;
    const model = await realpath(path.join(root, relative));
    if (path.relative(root, model).startsWith('..') || await fingerprint(model) !== sha) throw new Error('Model fingerprint changed.');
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
      if (pairedRun) {
        const candidates = contracts.candidate_roles;
        for (let round = 0; round < (remainingPairs ? 1 : 3); round++) {
          for (const [id, baselineId] of (remainingPairs ? remainingRolePairs : [['analyst', 'researcher'], ['tester', 'verifier'], ['media_reviewer', 'reviewer']])) {
            for (const variant of (round % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'])) {
              if (completedPairs.has([name, id, round, variant].join(':'))) continue;
              const definition = variant === 'baseline' ? contracts.generic_agent.roles.find(role => role.id === baselineId) : null;
              if (variant === 'baseline' && !definition) throw new Error('比較先のロールがありません。');
              const role = definition
                ? { ...definition, input_schema: contracts.schemas[definition.input_schema_ref],
                  output_schema: contracts.schemas[definition.output_schema_ref] }
                : { id, system_prompt: candidates.purposes[id], purpose: candidates.purposes[id],
                  input_schema: contracts.schemas[candidates.input_schema_ref], output_schema: contracts.schemas[candidates.output_schema_ref] };
              const begin = performance.now(), initialCalls = calls, initialResponses = responseMeasurements.length;
              let quality = { valid: false, passed: false }, code;
              try {
                const result = await execute({ role, input: { goal: candidateRoleQualityCases[id][0],
                  context: 'Synthetic evaluation', constraints: [], cycle: 0, phase: 'verification', phase_data: null,
                  latest_stage: 'verification', results: {},
                  workspace_root: '', workspace_files: [], workspace_media: [], context_summary: null,
                  user_output_language: 'Japanese', internal_language: 'English' },
                config: { ...baseConfig, core_workflow_enabled: false }, signal });
                quality = assessFullCandidateRole(id, result);
              } catch (error) { signal.throwIfAborted(); code = error.code ?? error.name; }
              await record({ phase: 'paired_role', model: name, role: id, baseline_role: baselineId, round, variant,
                ...quality, code, metrics: summarizeCandidateRoleMeasurements({ elapsedMs: performance.now() - begin,
                  requestCount: calls - initialCalls, responses: responseMeasurements.slice(initialResponses) }) });
            }
          }
        }
        continue;
      }
      if (candidateRun) {
        const candidates = contracts.candidate_roles;
        for (const [id, [goal]] of Object.entries(candidateRoleQualityCases)) {
          signal.throwIfAborted();
          if (!Object.hasOwn(candidates.purposes, id)) throw new Error('候補ロールの契約がありません。');
          const role = { id, system_prompt: candidates.purposes[id], purpose: candidates.purposes[id],
            input_schema: contracts.schemas[candidates.input_schema_ref], output_schema: contracts.schemas[candidates.output_schema_ref] };
          const roleStarted = performance.now(), initialCalls = calls, initialResponses = responseMeasurements.length;
          const measurements = () => summarizeCandidateRoleMeasurements({ elapsedMs: performance.now() - roleStarted,
            requestCount: calls - initialCalls, responses: responseMeasurements.slice(initialResponses) });
          try {
            const result = await execute({ role, input: { goal, context: 'Synthetic evaluation', constraints: [], cycle: 0,
              latest_stage: 'verification', results: {}, workspace_root: '', workspace_files: [], workspace_media: [],
              context_summary: null, user_output_language: 'Japanese', internal_language: 'English' },
            config: { ...baseConfig, core_workflow_enabled: false }, signal });
            await record({ phase: 'candidate_role_result', model: name, role: id, ...assessFullCandidateRole(id, result), metrics: measurements() });
          } catch (error) {
            signal.throwIfAborted();
            await record({ phase: 'candidate_role_result', model: name, role: id, valid: false, passed: false,
              code: error.code ?? error.name, metrics: measurements() });
          }
        }
        continue;
      }
      if (['--continue-role-quality-approved-60', '--recover-role-quality-approved-60'].includes(mode)) {
        const candidates = contracts.candidate_roles;
        const selected = name === 'gemma' ? ['media_reviewer', 'analyst', 'tester'] : ['media_reviewer'];
        for (const id of selected) {
          const role = { id, system_prompt: candidates.purposes[id], purpose: candidates.purposes[id],
            input_schema: contracts.schemas[candidates.input_schema_ref], output_schema: contracts.schemas[candidates.output_schema_ref] };
          const goals = {
            media_reviewer: '画像の指定寸法は1024x1024、実測は512x512です。内容の一致は未検証です。根拠と再確認事項を日本語で評価してください。',
            analyst: '観測値は処理時間10秒と20秒です。原因は未確認です。事実と仮説を分け、日本語で分析してください。',
            tester: '整数入力の許容範囲は1から10です。境界値と範囲外を含む検証方法を日本語で示してください。'
          };
          try {
            const result = await execute({ role, input: { goal: goals[id], context: 'Synthetic evaluation', constraints: [], cycle: 0,
              latest_stage: 'verification', results: {}, workspace_root: '', workspace_files: [], workspace_media: [],
              context_summary: null, user_output_language: 'Japanese', internal_language: 'English' },
              config: { ...baseConfig, core_workflow_enabled: false }, signal });
            await record({ phase: 'role_quality_final_result', model: name, role: id, ...assessCandidateRoleQuality(id, result) });
          } catch (error) {
            signal.throwIfAborted();
            await record({ phase: 'role_quality_final_result', model: name, role: id, passed: false, code: error.code ?? error.name });
          }
        }
        continue;
      }
      if (mode === '--continue-goal-approved-60') {
        await verifyGoal();
        continue;
      }
      const qualityMode = mode === '--continue-quality-approved-60';
      for (const id of ['reporter', 'charactor']) for (const core of (qualityMode ? [false] : [false, true]))
        for (const item of (qualityMode ? qualityCases : cases)) {
        const definition = contracts.generic_agent.roles.find(role => role.id === id);
        const role = { ...definition, input_schema: contracts.schemas[definition.input_schema_ref],
          output_schema: contracts.schemas[definition.output_schema_ref] };
        try {
          const result = await execute({ role, input: { goal: item.goal, constraints: [], phase: 'report',
            latest_stage: 'verification', results: {}, user_output_language: 'Japanese', internal_language: 'Japanese' },
            config: { ...baseConfig, override: { max_tokens: 1024, temperature: 1, top_p: 0.95, seed: 123 },
              core_workflow_enabled: core }, signal });
          const text = result.response_text;
          const unnecessary = typeof text === 'string' && /依頼が不足|具体的な依頼が必要|依頼内容を(?:入力|教えて)|作業が指定されてい/u.test(text);
          await record({ phase: qualityMode ? 'quality' : 'role', model: name, role: id, core, case: item.id, valid: true,
            passed: typeof text === 'string' && item.check(text) && !unnecessary, ...(qualityMode ? { unnecessary } : {}) });
        } catch (error) {
          signal.throwIfAborted();
          await record({ phase: qualityMode ? 'quality' : 'role', model: name, role: id, core, case: item.id,
            valid: false, code: error.code ?? error.name });
        }
      }
      if (mode !== '--run-approved-60') continue;
      const config = { api_server: 'http://127.0.0.1:' + port, generate_path: '/v1/chat/completions',
        model_id: 'local', protocol: 'koboldcpp', override: { temperature: 0, max_tokens: 512, seed: 123 } };
      const trial = createModelSettingTrial({ getConfig: async () => config, authorize: async () => true, complete,
        observe: async () => ({ ram: { free_bytes: freemem() } }), now: () => performance.now(), kind: 'local_model' });
      try { await record({ phase: 'settings', model: name, report: await trial({ temperature: 0.2 }, { signal }) }); }
      catch (error) { signal.throwIfAborted(); await record({ phase: 'settings', model: name, code: error.code ?? error.name }); }
    } finally { await processPort.stopProcess(child); child = null; }
  }
  await record({ phase: 'complete', calls });
  if (candidateRun) {
    const lines = (await readFile(ledger, 'utf8')).trim().split(/\r?\n/u).map(line => JSON.parse(line));
    console.log(JSON.stringify({ phase: 'candidate_role_summary', ...summarizeCandidateRoleEvaluation(lines) }));
  }
} finally { if (child) await processPort.stopProcess(child); }
