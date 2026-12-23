import path from 'node:path';

// 評価対象だけを許可するモデルディレクトリに設定する。
export function withLiveModelPaths(settings, model, executable) {
  return { ...settings, paths: { ...settings.paths, model_directories: [path.dirname(model.path)], model_file: path.basename(model.path),
    transcription_model_directories: [], transcription_model_file: '', embedding_model_directories: [], embedding_model_file: '',
    executable: executable.path, install_directory: path.dirname(executable.path) } };
}

export function applyLiveRoleTokenBudget(request, budget) {
  if (!budget || request?.response_format?.json_schema?.name !== budget.role + '_response') return request;
  if (!['core', 'executor', 'verifier'].includes(budget.role) || !Number.isSafeInteger(budget.max_tokens)
      || budget.max_tokens < 128 || budget.max_tokens > 4096
      || (Object.hasOwn(request, 'max_tokens') && Object.hasOwn(request, 'max_completion_tokens'))) {
    throw new TypeError('実測のロール別生成上限が不正です。');
  }
  const key = Object.hasOwn(request, 'max_completion_tokens') ? 'max_completion_tokens' : 'max_tokens';
  const requested = request[key];
  if (requested !== undefined && (!Number.isSafeInteger(requested) || requested < 1)) throw new TypeError('生成上限が不正です。');
  return { ...request, [key]: Math.min(requested ?? budget.max_tokens, budget.max_tokens) };
}

export function parseLoopbackPort(rawPort) {
  if (rawPort === undefined) return undefined;
  const port = Number(rawPort);
  if (typeof rawPort !== 'string' || !/^\d{1,5}$/u.test(rawPort) || port < 1 || port > 65535) {
    throw Object.assign(new TypeError('Invalid loopback port.'), { code: 'SMOKE_PORT_INVALID' });
  }
  return port;
}

export function parseLiveWorkflowOptions(args = []) {
  const options = { benchmarkFile: 'core-workflow-benchmark.json', caseId: '', caseIds: [], allCases: false, routerComparison: false,
    repetitions: 1, warmupCount: 0, retryLimit: 1, seed: 42, temperature: 0, maxTokens: 1024, answerScenario: '', diagnosticFailRole: '', compressionProbe: false, budgetProbe: false, provenanceProbe: false, retrievalProbe: false, partialChangeProbe: false, preflightProbe: false, structuredOutputProbe: false, nonStreaming: false, roleTokenBudget: null };
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === '--help') return { ...options, help: true };
    if (option === '--all') { options.allCases = true; continue; }
    if (option === '--router-comparison') { options.routerComparison = true; continue; }
    if (option === '--compression-probe') { options.compressionProbe = true; continue; }
    if (option === '--budget-probe') { options.budgetProbe = true; continue; }
    if (option === '--provenance-probe') { options.provenanceProbe = true; continue; }
    if (option === '--retrieval-probe') { options.retrievalProbe = true; continue; }
    if (option === '--partial-change-probe') { options.partialChangeProbe = true; continue; }
    if (option === '--preflight-probe') { options.preflightProbe = true; continue; }
    if (option === '--structured-output-probe') { options.structuredOutputProbe = true; continue; }
    if (option === '--non-streaming') { options.nonStreaming = true; continue; }
    const fields = new Map([['--benchmark-file', 'benchmarkFile'], ['--case', 'caseId'], ['--cases', 'caseIds'],
      ['--repetitions', 'repetitions'], ['--warmups', 'warmupCount'], ['--retry-limit', 'retryLimit'], ['--seed', 'seed'],
      ['--temperature', 'temperature'], ['--max-tokens', 'maxTokens'], ['--answer-scenario', 'answerScenario'],
      ['--role-token-budget', 'roleTokenBudget'],
      ['--diagnostic-fail-role', 'diagnosticFailRole']]);
    const field = fields.get(option);
    if (!field) throw new TypeError(`不明な引数です: ${option}`);
    const value = args[++index];
    if (typeof value !== 'string' || !value.trim() || value.startsWith('--')) throw new TypeError(`${option} の値がありません。`);
    if (field === 'caseIds') {
      const ids = value.split(',');
      if (options.caseIds.length || ids.length < 2 || ids.length > 20 || new Set(ids).size !== ids.length
          || ids.some((id) => !/^[a-z0-9][a-z0-9._-]{0,79}$/iu.test(id))) {
        throw new TypeError('--cases には重複のない2〜20件の識別子を指定してください。');
      }
      options.caseIds = ids;
      continue;
    }
    options[field] = ['repetitions', 'warmupCount', 'retryLimit', 'seed', 'maxTokens'].includes(field) ? Number(value)
      : field === 'temperature' ? Number(value) : value;
  }
  if ([options.allCases, Boolean(options.caseId), options.caseIds.length > 0, options.routerComparison].filter(Boolean).length !== 1) {
    throw Object.assign(new TypeError('--case または --all または --cases または --router-comparison の一つを指定してください。'), { code: 'LIVE_WORKFLOW_OPTIONS_REQUIRED' });
  }
  if (options.routerComparison && (options.repetitions !== 1 || options.warmupCount !== 0 || options.answerScenario || options.diagnosticFailRole)) {
    throw new RangeError('Router比較は一回、warmupなしで実行してください。');
  }
  if (options.compressionProbe && (!options.caseId || options.repetitions !== 1 || options.warmupCount !== 0)) {
    throw new RangeError('文脈圧縮の実測は単一ケース、一回、warmupなしで実行してください。');
  }
  if (options.budgetProbe && (!options.caseId || options.repetitions !== 1 || options.warmupCount !== 0)) {
    throw new RangeError('予算の実測は単一ケース、一回、warmupなしで実行してください。');
  }
  if (options.retrievalProbe && (!options.caseId || options.repetitions !== 1 || options.warmupCount !== 0 || options.routerComparison)) {
    throw new RangeError('関連取得の実測は単一ケース、一回、warmupなしで指定してください。');
  }
  if (options.partialChangeProbe && (!options.caseId || options.repetitions !== 1 || options.warmupCount !== 0
      || options.retrievalProbe || options.routerComparison)) {
    throw new RangeError('部分差分実測は単一ケース一回で他の取得実測と分けてください。');
  }
  if (options.preflightProbe && (!options.caseId || options.repetitions !== 1 || options.warmupCount !== 0
      || options.partialChangeProbe || options.retrievalProbe || options.compressionProbe || options.budgetProbe
      || options.provenanceProbe || options.diagnosticFailRole || options.answerScenario || options.structuredOutputProbe)) {
    throw new RangeError('事前確認は単一ケース一回で他の実測と分けてください。');
  }
  if (options.structuredOutputProbe && (!options.caseId || options.repetitions !== 1 || options.warmupCount !== 0
      || options.partialChangeProbe || options.retrievalProbe || options.compressionProbe || options.budgetProbe
      || options.provenanceProbe || options.diagnosticFailRole || options.answerScenario)) {
    throw new RangeError('構造化出力は単一ケース一回で他の実測と分けてください。');
  }
  if (options.provenanceProbe && (!options.caseId || !options.compressionProbe || options.repetitions !== 1 || options.warmupCount !== 0)) {
    throw new RangeError('根拠の実測は圧縮付きの単一ケース、一回、warmupなしで実行してください。');
  }
  if (options.roleTokenBudget !== null) {
    const match = /^(core|executor|verifier):(\d{3,4})$/u.exec(options.roleTokenBudget);
    if (!match || Number(match[2]) < 128 || Number(match[2]) > 4096 || options.routerComparison) {
      throw new RangeError('ロール別生成上限を core、executor、verifier と128〜4096で指定してください。');
    }
    options.roleTokenBudget = { role: match[1], max_tokens: Number(match[2]) };
  }
  if (!Number.isSafeInteger(options.repetitions) || options.repetitions < 1 || options.repetitions > 10
      || !Number.isSafeInteger(options.warmupCount) || options.warmupCount < 0 || options.warmupCount > 85
      || !Number.isSafeInteger(options.retryLimit) || options.retryLimit < 0 || options.retryLimit > 5
      || !Number.isSafeInteger(options.seed) || options.seed < -1
      || typeof options.temperature !== 'number' || !Number.isFinite(options.temperature) || options.temperature < 0 || options.temperature > 2
      || !Number.isSafeInteger(options.maxTokens) || options.maxTokens < 512 || options.maxTokens > 4096
      || !['', 'arithmetic', 'material_perception'].includes(options.answerScenario)) {
    throw new RangeError('Workflow E2E generation options are outside supported ranges.');
  }
  if (options.diagnosticFailRole && (options.diagnosticFailRole !== 'verifier' || options.allCases
      || options.repetitions !== 1 || options.warmupCount !== 0)) {
    throw new RangeError('Diagnostic failure requires one case, one repetition, no warmups, and verifier.');
  }
  return options;
}
