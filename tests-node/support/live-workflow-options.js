export function parseLoopbackPort(rawPort) {
  if (rawPort === undefined) return undefined;
  const port = Number(rawPort);
  if (typeof rawPort !== 'string' || !/^\d{1,5}$/u.test(rawPort) || port < 1 || port > 65535) {
    throw Object.assign(new TypeError('Invalid loopback port.'), { code: 'SMOKE_PORT_INVALID' });
  }
  return port;
}

export function parseLiveWorkflowOptions(args = []) {
  const options = { benchmarkFile: 'core-workflow-benchmark.json', caseId: '', allCases: false,
    repetitions: 1, warmupCount: 0, retryLimit: 1, seed: 42, temperature: 0, maxTokens: 1024, answerScenario: '', diagnosticFailRole: '' };
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === '--help') return { ...options, help: true };
    if (option === '--all') { options.allCases = true; continue; }
    const fields = new Map([['--benchmark-file', 'benchmarkFile'], ['--case', 'caseId'],
      ['--repetitions', 'repetitions'], ['--warmups', 'warmupCount'], ['--retry-limit', 'retryLimit'], ['--seed', 'seed'],
      ['--temperature', 'temperature'], ['--max-tokens', 'maxTokens'], ['--answer-scenario', 'answerScenario'],
      ['--diagnostic-fail-role', 'diagnosticFailRole']]);
    const field = fields.get(option);
    if (!field) throw new TypeError(`不明な引数です: ${option}`);
    const value = args[++index];
    if (typeof value !== 'string' || !value.trim() || value.startsWith('--')) throw new TypeError(`${option} の値がありません。`);
    options[field] = ['repetitions', 'warmupCount', 'retryLimit', 'seed', 'maxTokens'].includes(field) ? Number(value)
      : field === 'temperature' ? Number(value) : value;
  }
  if (options.allCases === Boolean(options.caseId)) {
    throw Object.assign(new TypeError('--case または --all のどちらか一方を指定してください。'), { code: 'LIVE_WORKFLOW_OPTIONS_REQUIRED' });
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
