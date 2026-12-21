import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { createRoleExecutionApplication } from '../src/application/role-execution-application.js';

// 接続先の対応を合成通信で模擬し、実際のローカル検証と再試行を通す。
export async function evaluateStructuredOutputCases() {
  const role = { id: 'reviewer', system_prompt: 'synthetic', purpose: 'synthetic review',
    input_schema: { type: 'object', required: ['goal'], properties: { goal: { type: 'string' } }, additionalProperties: false },
    output_schema: { type: 'object', required: ['result', 'role_text'], additionalProperties: false,
      properties: { result: { type: 'string', enum: ['ok'] }, role_text: { type: 'string', minLength: 1 } } } };
  const cases = [];
  for (const mode of ['supported', 'partial', 'unsupported']) {
    let calls = 0;
    let schemaRequests = 0;
    let invalidJson = 0;
    let rejections = 0;
    const execute = createRoleExecutionApplication({ resolveSystemPrompt: async () => 'synthetic',
      sendCompletion: async (_config, request) => {
        calls++;
        if (request.response_format?.type === 'json_schema') schemaRequests++;
        const content = mode === 'unsupported' ? '{invalid' : mode === 'partial' && calls === 1
          ? '{"result":"ok"}' : '{"result":"ok","role_text":"done"}';
        try { JSON.parse(content); } catch { invalidJson++; }
        return { choices: [{ finish_reason: 'stop', message: { content } }] };
      } });
    const start = performance.now();
    let accepted = false;
    try {
      const result = await execute({ role, input: { goal: 'synthetic' }, config: { json_retry_limit: 1 },
        onValidationRejection: () => { rejections++; } });
      accepted = result.result === 'ok' && result.role_text === 'done';
    } catch { /* 不正な出力は拒否として集計する。 */ }
    cases.push({ mode, accepted, calls, retries: Math.max(0, calls - 1), schema_requests: schemaRequests,
      invalid_json_responses: invalidJson, validation_rejections: rejections,
      elapsed_ms: performance.now() - start });
  }
  return { cases };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.stdout.write(`${JSON.stringify(await evaluateStructuredOutputCases())}\n`);
}
