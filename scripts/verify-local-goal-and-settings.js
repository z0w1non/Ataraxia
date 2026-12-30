import { readModelStorageDirectory } from './model-storage-directory.js';
import { createReadStream } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { performance } from 'node:perf_hooks';
import { freemem } from 'node:os';
import path from 'node:path';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createKoboldCppProcessPort } from '../src/platform/koboldcpp-process-port.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createKoboldCppLaunchPlan } from '../src/domain/koboldcpp-launch.js';
import { createSessionGoalContinuationApplication } from '../src/application/session-goal-continuation-application.js';
import { createModelSettingTrial } from '../src/application/model-setting-trial.js';
import { evaluateSessionGoal } from '../src/domain/session-goal-evaluation.js';
import { assertJsonSchema } from '../src/domain/json-schema-validation.js';
import { getSessionGoalControlRoles, bindSessionGoalControlRole, validateSessionGoalControlOutput } from '../src/domain/session-goal-control-roles.js';

// 承認済み測定の再確認には、その都度明示的な実行許可が必要になる。
const settingsOnly = process.argv.slice(2).join(' ') === '--settings-trial-2';
const maxCalls = settingsOnly ? 2 : 3;
if (process.platform !== 'win32' || process.arch !== 'x64'
    || (!settingsOnly && process.argv.slice(2).join(' ') !== '--completed-evidence-3')) throw new Error('明示実行が必要です。');
const signal = AbortSignal.timeout(900000);
const inspect = createKoboldCppPortOwnershipInspector();
const spawn = createPlatformBackgroundSpawn({ platform: 'win32', reportChildPid: true,
  resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }) });
const processPort = createKoboldCppProcessPort({ spawnImpl: spawn });
let child, calls = 0, port;
const log = data => console.log(JSON.stringify(data));
async function complete(_config, request, options = {}) {
  signal.throwIfAborted();
  if (calls >= maxCalls || await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') {
    throw new Error('Measurement budget or ownership unavailable.');
  }
  calls++;
  const response = await fetch('http://127.0.0.1:' + port + '/v1/chat/completions', {
    method: 'POST', redirect: 'error', credentials: 'omit', headers: { 'content-type': 'application/json' },
    signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : []), AbortSignal.timeout(120000)]),
    body: JSON.stringify({ model: 'local', temperature: 0, seed: 123, max_tokens: 1024, ...request, stream: false })
  });
  if (!response.ok) { await response.body?.cancel(); throw new Error('Completion HTTP ' + response.status); }
  return response.json();
}
function parse(response) {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('Missing completion.');
  return JSON.parse(content.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/giu, ''));
}
try {
  const model = await realpath(path.join(readModelStorageDirectory(), 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf'));
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(model, { signal })) hash.update(chunk);
  if (hash.digest('hex') !== 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165') throw new Error('Model fingerprint changed.');
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  port = server.address().port;
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (await inspect({ port }) !== 'unbound') throw new Error('Port is occupied.');
  const executablePath = await realpath(path.resolve('runtime/koboldcpp/koboldcpp.exe'));
  const executableHash = createHash('sha256');
  for await (const chunk of createReadStream(executablePath, { signal })) executableHash.update(chunk);
  if (executableHash.digest('hex') !== '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9') throw new Error('Executable fingerprint changed.');
  const plan = createKoboldCppLaunchPlan({ executablePath, modelDirectory: path.dirname(model), pathApi: path,
    settings: { server: { host: '127.0.0.1', port }, paths: { model_file: model, model_directories: [path.dirname(model)] },
      request_parameters: { context_size: 8192 }, startup_parameters: [
        { name: 'threads', value: 0 }, { name: 'gpulayers', value: -1 }, { name: 'batchsize', value: 256 },
        { name: 'ubatchsize', value: 128 }, { name: 'quantkv', value: 'q8_0' }] } });
  child = await processPort.startProcess(plan);
  await processPort.waitUntilReady({ host: '127.0.0.1', port, child, timeoutMs: 180000, signal });
  if (settingsOnly) {
    const config = { api_server: 'http://127.0.0.1:' + port, generate_path: '/v1/chat/completions',
      model_id: 'local', protocol: 'koboldcpp', override: { temperature: 0, max_tokens: 512, seed: 123 } };
    const trial = createModelSettingTrial({ getConfig: async () => config, authorize: async () => true, complete,
      observe: async () => ({ ram: { free_bytes: freemem() } }), now: () => performance.now(), kind: 'local_model' });
    log({ phase: 'settings_trial', report: await trial({ temperature: 0.2 }, { signal }), calls });
  } else {
  const goal = { schema_version: 1, revision: 1, mode_enabled: true, progress: null,
    goal: { original: 'Return a JSON object with color equal to red.', conditions: [], constraints: [] } };
  const evidence = [{ id: 'e0', criterion_id: 'goal:original', kind: 'verification', outcome: 'passed', revision: 1 }];
  const roles = getSessionGoalControlRoles();
  let control = { goal_revision: 1, revision: 2, status: 'ready' }, dispatches = 0, stopped = false, app, repairs = 0;
  const snapshot = async () => ({ project: 'p', session: 's', goalRevision: 1, version: 'v' + evidence.length,
    instructions: [], evidence: structuredClone(evidence), blockers: [],
    work: ['goal:original'].map((criterion_id, index) => ({
      id: 'w' + index, criterion_id, available: !evidence.some(item => item.criterion_id === criterion_id) })) });
  app = createSessionGoalContinuationApplication({
    getGoal: async () => goal, getHead: async () => 'head-' + evidence.length,
    refreshEvidence: async () => {}, loadEvidence: snapshot,
    verifyEvidence: async (_p, _s, _r, version) => version === 'v' + evidence.length,
    recordAssessment: async ({ proposal }) => evaluateSessionGoal({ ...await snapshot(), goalState: goal }, proposal),
    createId: () => 'request-' + calls,
    proposeRole: async ({ roleId, prior, signal: roleSignal }) => {
      const current = { ...await snapshot(), goalState: goal };
      const definition = bindSessionGoalControlRole(roles.find(item => item.id === roleId), current);
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await complete({}, { response_format: { type: 'json_schema', json_schema: {
          name: roleId, strict: true, schema: definition.output_schema } }, messages: [
          { role: 'system', content: definition.system_prompt + ' Return only JSON matching this schema: ' + JSON.stringify(definition.output_schema)
            + ' Use revision ' + current.goalRevision + ' exactly. Use exact criterion and evidence IDs from the snapshot. '
            + 'If every criterion has passed verification, use complete and satisfied with the matching evidence IDs. '
            + 'Without evidence, mark criteria unmet. '
            + (attempt ? 'The previous response was rejected. Check all required fields and IDs.' : '') },
          { role: 'user', content: JSON.stringify({ snapshot: current, prior }) }
        ] }, { signal: roleSignal });
        let proposal;
        try {
          proposal = parse(response);
          assertJsonSchema(proposal, definition.output_schema);
          validateSessionGoalControlOutput(roleId, proposal, { snapshot: current,
            assessment: prior?.proposal ? evaluateSessionGoal(current, prior.proposal) : undefined });
          return { roleId, goalRevision: 1, evidenceVersion: current.version, proposal };
        } catch (error) {
          const choice = response?.choices?.[0];
          const reason = ['required property', 'additional property', 'expected', 'enum', 'pattern', 'minLength', 'maxLength']
            .find(value => error.message.includes(value)) ?? error.code ?? 'domain_validation';
          log({ phase: 'role_rejected', role: roleId, stage: proposal ? 'validation' : 'json', reason,
            finish_reason: choice?.finish_reason ?? null, content_length: choice?.message?.content?.length ?? null });
          if (repairs++ >= 1 || calls >= 3) throw error;
        }
      }
      throw new Error('Role validation failed.');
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
      const criterion = scope.criterion === goal.goal.original ? 'goal:original' : 'condition:0';
      const result = parse(await complete({}, { messages: [{ role: 'user', content: scope.criterion }] }, { signal: requestSignal }));
      const valid = criterion === 'goal:original' ? result.color === 'red' : result.count === 2;
      if (!valid) return { complete: false };
      evidence.push({ id: 'e' + evidence.length, criterion_id: criterion, kind: 'verification', outcome: 'passed', revision: 1 });
      return { complete: true };
    }
  });
  try {
    const result = await app.run({ project: 'p', session: 's' });
    log({ phase: 'goal_first', status: result.status, reason: result.reason, evidence: evidence.length, calls });
  } catch (error) {
    log({ phase: 'goal_stopped', expected: stopped, code: error.code ?? error.name, evidence: evidence.length, calls });
  }
  if (stopped && evidence.length === 1) {
    control = { ...control, status: 'ready', active_request: null };
    const result = await app.run({ project: 'p', session: 's' });
    log({ phase: 'goal_resumed', status: result.status, reason: result.reason, evidence: evidence.length, dispatches, calls });
  }
  }
  log({ phase: 'complete', calls, unused: maxCalls - calls });
} finally {
  if (child) await processPort.stopProcess(child);
}
