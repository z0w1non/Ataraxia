import { readModelStorageDirectory } from './model-storage-directory.js';
import { createLocalModelTokenCountAdapter } from '../src/platform/local-model-token-count-adapter.js';
import { createReadStream } from 'node:fs';
import { open, readFile, realpath, appendFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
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
import { negativeRoleCases } from './negative-role-quality-cases.js';
import { assessFullCandidateRole, candidateRoleQualityCases, summarizeCandidateRoleMeasurements } from './candidate-role-quality-cases.js';

const resume = process.argv[2] === '--resume-unmeasured-role-cases';
const revision = process.argv[2] === '--evaluate-role-prompt-revision';
const diagnostic = process.argv[2] === '--diagnose-role-prompt';
const retest = process.argv[2] === '--retest-diagnostician';
const minutes = Number(process.argv[3]);
if (process.platform !== 'win32' || process.arch !== 'x64' || (diagnostic || retest
  ? process.argv.length !== 4 || !/^role-prompt-revision-[a-f0-9-]{36}\.jsonl$/u.test(process.argv[3])
  : revision
  ? process.argv.length !== 4 || ![30, 60].includes(minutes)
  : process.argv.length !== 3 || !['--evaluate-unmeasured-role-cases', '--resume-unmeasured-role-cases'].includes(process.argv[2]))) {
  throw new Error('明示実行と許可された時間の指定が必要です。');
}
const remainingRolePairs = [
  ['creator','reporter'], ['editor','improver'], ['designer','planner'], ['diagnostician','researcher'],
  ['tester','verifier'],
  ['consistency_checker','reviewer'], ['synthesizer','reporter'], ['critic','reviewer'],
  ['strategist','planner'], ['fact_checker','reviewer'], ['context_selector','context_compressor'],
  ['memory_curator','researcher'], ['decision_maker','planner'], ['estimator','planner'], ['risk_assessor','impact_reviewer'],
  ['quality_assessor','verifier'], ['ideator','planner'], ['transformer','improver'], ['optimizer','improver'],
  ['progress_manager','planner'], ['coordinator','router'], ['knowledge_manager','researcher'], ['clarifier','researcher'],
  ['retrospector','reviewer'], ['media_planner','planner'], ['prompt_designer','planner'],
  ['media_generator','planner'], ['media_editor','improver'], ['storyboard_designer','planner'], ['audio_director','planner']
];
const models = [
  ['gemma', 'LLM/GGUF/Text/Gemma-4/Base/gemma-4-12B-it-qat-UD-Q4_K_XL.gguf', 'cc9ff072e0a8203429ed854e6662c17a6c2bc1e5dca5b475dd4736caaacbc165'],
  ['qwen', 'LLM/GGUF/Text/Qwen/huihui-ai_Qwen3-14B-abliterated-Q4_K_M.gguf', 'd76889059a3bfab30bc565012a0184827ff2bdc10197f6babc24541b98451dbe'],
  ['huihui', 'LLM/GGUF/Text/Gemma-4/Abliterated/Huihui-gemma-4-12B-it-qat-q4_0-unquantized-abliterated-Q4_K.gguf', '8cfe39c96b966b2bc99d908315404914e9128fb35e134ca36f1a199507d6da6b']
];
const original = diagnostic || retest ? (await readFile(path.join('runtime', process.argv[3]), 'utf8')).trim().split(/\r?\n/u).map(JSON.parse) : null;
if ((diagnostic || retest) && (original[0]?.mode !== 'prompt_revision' || original.at(-1)?.phase !== 'complete'
    || !Number.isSafeInteger(original[0].deadline) || original[0].deadline - original[0].started > 3600000)) {
  throw new Error('元の許可台帳が不正です。');
}
const ledger = path.resolve(revision || diagnostic || retest ? `runtime/role-prompt-revision-${randomUUID()}.jsonl`
  : resume ? 'runtime/unmeasured-role-cases-resume.jsonl' : 'runtime/unmeasured-role-cases.jsonl');
const deadline = diagnostic || retest ? Math.min(original[0].deadline, Date.now() + (diagnostic ? 300000 : 600000))
  : revision ? Date.now() + minutes * 60000 : Date.parse('2026-12-27T16:54:41Z');
if (Date.now() >= deadline) throw new Error('承認時間を超過しました。');
const completedPairs = new Set(), groups = new Map();
for (const file of ['runtime/approved-remaining-role-pairs.jsonl','runtime/renewed-remaining-role-pairs.jsonl']) {
  for (const row of (await readFile(file,'utf8')).trim().split(/\r?\n/u).map(JSON.parse).filter(row=>row.phase==='paired_role')) {
    const key=[row.model,row.role,row.round].join(':'); const group=groups.get(key)??{}; group[row.variant]=row; groups.set(key,group);
  }
}
for (const [key,group] of groups) if(group.baseline?.valid && group.candidate?.valid) for(const variant of ['baseline','candidate']) completedPairs.add(key+':'+variant);
const pairLimit = diagnostic ? 6 : retest ? 18 : 720, pairedRun = true, priorCalls = 0, candidateRun = false;
const recorded = new Set();
if (resume) {
  const prior = (await readFile('runtime/unmeasured-role-cases.jsonl', 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
  if (prior[0]?.phase !== 'start' || prior[0].deadline !== deadline || prior.at(-1)?.phase === 'complete') {
    throw new Error('再開台帳が不正です。');
  }
  for (const row of prior.filter(row => row.phase === 'paired_role')) {
    recorded.add([row.model, row.role, row.case_kind, row.round, row.variant].join(':'));
  }
}
const handle = await open(ledger, 'wx');
try { await handle.writeFile(JSON.stringify({ phase: 'start', started: Date.now(), deadline, limit: pairLimit,
  reused_variants: revision || diagnostic || retest ? 0 : completedPairs.size,
  ...(revision ? { mode: 'prompt_revision' } : diagnostic ? { mode: 'prompt_diagnostic' } : retest ? { mode: 'prompt_retest' } : {}) }) + '\n'); }
finally { await handle.close(); }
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
if (revision || diagnostic || retest) {
  const promptHashes = {};
  for (const id of ['diagnostician', 'optimizer', 'researcher', 'improver']) {
    const content = await readFile(path.resolve('data/default-user/sysprompt', id + '.json'));
    promptHashes[id] = createHash('sha256').update(content).digest('hex');
  }
  if (diagnostic && JSON.stringify(promptHashes) !== JSON.stringify(original.find(row => row.phase === 'prompt_fingerprints')?.sha256)) {
    throw new Error('元のプロンプト指紋が変わっています。');
  }
  if (retest) {
    const previous = original.find(row => row.phase === 'prompt_fingerprints')?.sha256;
    if (!previous || promptHashes.diagnostician === previous.diagnostician
        || ['optimizer', 'researcher', 'improver'].some(id => promptHashes[id] !== previous[id])) {
      throw new Error('診断プロンプト以外の指紋が変わっています。');
    }
  }
  await record({ phase: 'prompt_fingerprints', sha256: promptHashes, ledger: path.basename(ledger) });
}
const baseConfig = { protocol: 'koboldcpp', model_id: 'local', streaming_enabled: false, json_retry_limit: 0,
  user_output_language: 'Japanese', override: { context_size: 8192, max_tokens: 1024, temperature: 1, top_p: 0.95, seed: 123 } };
const countLocalTokens = createLocalModelTokenCountAdapter({ fetchImpl: async (url, options) => {
  if (!child || await inspect({ port, pid: await child.listenerPid, ownsPid: child.ownsPid, signal }) !== 'owned') throw new Error('Tokenizer ownership unavailable.');
  return fetch(url, { ...options, redirect: 'error', signal: AbortSignal.any([signal, ...(options.signal ? [options.signal] : [])]) });
} });
const execute = createRoleExecutionApplication({
  // 残枠の役割評価ではUTF-8バイト数とメッセージごとの余裕を上限として使う。
  countTokens: async (_config, messages) => countLocalTokens({ protocol: 'koboldcpp', api_server: 'http://127.0.0.1:' + port }, messages),
  resolveSystemPrompt: async role => {
    try {
      const text = await readFile(path.resolve('data/default-user/sysprompt', role.id + '.json'), 'utf8');
      const parsed = JSON.parse(text.replace(/^\uFEFF/u, ''));
      return parsed.content ?? parsed.description ?? parsed.prompt ?? parsed.text ?? role.purpose;
    } catch (error) { if (error.code !== 'ENOENT') throw error; return role.purpose; }
  },
  sendCompletion: complete, monotonicNow: () => performance.now(), resolveCoreGenerationConfig: coreGenerationConfig
});
try {
  const executablePath = await realpath(path.resolve('runtime/koboldcpp/koboldcpp.exe'));
  if (await fingerprint(executablePath) !== '7c5b28ef064a8e3671884947bb6814215b6b78d77ac41ee5e44caa71f3d7d5a9') throw new Error('Executable fingerprint changed.');
  const root = await realpath(readModelStorageDirectory());
  const roles = diagnostic || retest ? [['diagnostician', 'researcher']] : revision ? [['diagnostician', 'researcher'], ['optimizer', 'improver']]
    : remainingRolePairs.filter(([id]) => Object.hasOwn(negativeRoleCases, id));
  if (roles.length !== (diagnostic || retest ? 1 : revision ? 2 : 24)) throw new Error('Role selection changed.');
  for (const [name, relative, sha] of (diagnostic ? models.filter(([name]) => name === 'qwen') : models)) {
    signal.throwIfAborted();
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
      for (const [id, baselineId] of roles) for (let round = 0; round < 3; round++)
        for (const kind of ['positive', 'negative']) {
          if (diagnostic && kind !== 'negative') continue;
          if (!revision && !retest && kind === 'positive' && (round === 0 || id === 'tester')) continue;
          for (const variant of (retest ? ['candidate'] : round % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate'])) {
            if (recorded.has([name, id, kind, round, variant].join(':'))) continue;
            const definition = variant === 'baseline' ? contracts.generic_agent.roles.find(role => role.id === baselineId) : null;
            if (variant === 'baseline' && !definition) throw new Error('Comparison role unavailable.');
            const candidates = contracts.candidate_roles;
            const role = definition
              ? { ...definition, input_schema: contracts.schemas[definition.input_schema_ref], output_schema: contracts.schemas[definition.output_schema_ref] }
              : { id, system_prompt: candidates.purposes[id], purpose: candidates.purposes[id],
                  input_schema: contracts.schemas[candidates.input_schema_ref], output_schema: contracts.schemas[candidates.output_schema_ref] };
            const entry = kind === 'positive' ? candidateRoleQualityCases[id] : negativeRoleCases[id];
            const begin = performance.now(), initialCalls = calls, initialResponses = responseMeasurements.length;
            let quality = { valid: false, passed: false }, code, diagnosticText;
            try {
              const result = await execute({ role, input: { goal: entry[0], context: 'Synthetic evaluation', constraints: [],
                cycle: 0, phase: 'verification', phase_data: null, latest_stage: 'verification', results: {},
                workspace_root: '', workspace_files: [], workspace_media: [], context_summary: null, target_tokens: 512,
                available_next_stages: [{ id: 'verification', role: 'verifier', purpose: 'Verify the synthetic result' }],
                user_output_language: 'Japanese', internal_language: 'English' },
                config: { ...baseConfig, core_workflow_enabled: false }, signal });
              const text = typeof result?.result === 'string' && typeof result?.role_text === 'string'
                ? result.result + '\n' + result.role_text : '';
              if (diagnostic) diagnosticText = text;
              quality = { valid: Boolean(text.trim()), passed: Boolean(text.trim()) && /[ぁ-んァ-ン一-龯]/u.test(text)
                && entry[1].every(pattern => pattern.test(text)) };
            } catch (error) { signal.throwIfAborted(); code = error.code ?? error.name; }
            await record({ phase: 'paired_role', model: name, role: id, baseline_role: baselineId, round, case_kind: kind,
              variant, ...quality, code, ...(diagnostic ? { synthetic_text: diagnosticText } : {}),
              metrics: summarizeCandidateRoleMeasurements({ elapsedMs: performance.now() - begin,
                requestCount: calls - initialCalls, responses: responseMeasurements.slice(initialResponses) }) });
          }
        }
    } finally { await processPort.stopProcess(child); child = null; }
  }
  await record({ phase: 'complete', calls });
} finally { if (child) await processPort.stopProcess(child); }
