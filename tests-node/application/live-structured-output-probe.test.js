import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLiveStructuredOutput } from '../support/live-structured-output-probe.js';
import { parseLiveWorkflowOptions } from '../support/live-workflow-options.js';

test('出力制約の比較は実ロール検証を維持して使用量と拒否を集計する', async () => {
  const formats = [];
  const result = await evaluateLiveStructuredOutput({ config: {}, countTokens: async () => 100, sendCompletion: async (_config, request) => {
    formats.push(request.response_format.type);
    return { choices: [{ finish_reason: 'stop', message: { content: '{"result":"ok","role_text":"done"}' } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 } };
  } });
  assert.deepEqual(formats, ['json_schema', 'json_object', 'text']);
  assert.ok(result.cases.every((entry) => entry.accepted && entry.calls[0].completion_tokens === 5));
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--structured-output-probe']).structuredOutputProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'dev-001', '--structured-output-probe', '--preflight-probe']));
});
