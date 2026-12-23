import { performance } from 'node:perf_hooks';
import { createRoleExecutionApplication, summarizeModelCompletion } from '../../src/application/role-execution-application.js';

// 同じロールを異なる出力制約で実行し、本文を保存せず品質と費用を集計する。
export async function evaluateLiveStructuredOutput({ sendCompletion, countTokens, config, now = () => performance.now() } = {}) {
  if (typeof sendCompletion !== 'function' || typeof now !== 'function') throw new TypeError('A completion port and clock are required.');
  const role = { id: 'reviewer', system_prompt: 'synthetic', purpose: 'synthetic review',
    input_schema: { type: 'object', required: ['goal'], properties: { goal: { type: 'string' } }, additionalProperties: false },
    output_schema: { type: 'object', required: ['result', 'role_text'], additionalProperties: false,
      properties: { result: { type: 'string', enum: ['ok'] }, role_text: { type: 'string', minLength: 1 } } } };
  const cases = [];
  for (const mode of ['schema', 'object', 'text']) {
    const calls = [];
    let rejections = 0, accepted = false, failureCode = null;
    const execute = createRoleExecutionApplication({ countTokens, monotonicNow: now, resolveSystemPrompt: async () => 'Return result ok and a short role_text describing the result.',
      sendCompletion: async (effectiveConfig, request, context) => {
        const format = mode === 'schema' ? request.response_format : { type: mode === 'object' ? 'json_object' : 'text' };
        const response = await sendCompletion(effectiveConfig, { ...request, response_format: format }, context);
        const summary = summarizeModelCompletion(response);
        let validJson = false;
        try { JSON.parse(response?.choices?.[0]?.message?.content); validJson = true; } catch { /* 不正応答を記録する。 */ }
        calls.push({ valid_json: validJson, ...summary });
        return response;
      } });
    const start = now();
    try {
      const result = await execute({ role, input: { goal: 'Check that 2 + 2 = 4.' },
        config: { ...config, streaming_enabled: false, json_retry_limit: 1, user_output_language: 'English' },
        onValidationRejection: () => { rejections++; } });
      accepted = result.result === 'ok' && typeof result.role_text === 'string' && result.role_text.trim().length > 0;
    } catch (error) {
      failureCode = typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code) ? error.code : 'EXECUTION_FAILED';
    }
    cases.push({ mode, accepted, calls, rejections, failure_code: failureCode, elapsed_ms: Math.max(0, now() - start) });
  }
  return { cases, scope: 'single_local_backend_synthetic_task' };
}
