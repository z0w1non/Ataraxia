import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoleExecutionApplication } from '../../src/application/role-execution-application.js';
import { getConversationContextMessages } from '../../src/domain/conversation-context.js';

function role(overrides = {}) {
  return {
    id: 'researcher',
    system_prompt: 'agent_researcher',
    purpose: 'Research facts',
    input_schema: {
      type: 'object', required: ['goal', 'user_output_language', 'internal_language'],
      properties: {
        goal: { type: 'string', minLength: 1 },
        context: { type: 'string' },
        user_output_language: { type: 'string' },
        internal_language: { type: 'string' },
      }, additionalProperties: false,
    },
    output_schema: {
      type: 'object', required: ['result', 'role_text'],
      properties: {
        result: { type: 'string' }, role_text: { type: 'string', minLength: 1 },
      }, additionalProperties: false,
    },
    ...overrides,
  };
}

function dependencies(sendCompletion, options = {}) {
  return {
    resolveSystemPrompt: async (definition) => `Prompt for ${definition.id}`,
    sendCompletion,
    ...options,
  };
}

test('builds a role request from schema-selected input and returns locally validated output', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }));
  const result = await execute({
    role: role(), input: { goal: 'Find facts', context: 'source', ignored: 'private' },
    config: { user_output_language: 'Japanese', json_retry_limit: 0 },
  });
  assert.deepEqual(result, { result: 'found', role_text: '調査しました' });
  assert.deepEqual(sent.messages, [
    { role: 'system', content: 'Prompt for researcher\n\n# GUI role result\nInclude a non-empty, user-readable `role_text` string describing the work performed or result. Whitespace-only text is invalid. Write it in the configured user output language.' },
    { role: 'user', content: JSON.stringify({ goal: 'Find facts', context: 'source', user_output_language: 'Japanese', internal_language: 'English' }, null, 2) },
  ]);
  assert.equal(sent.stream, false);
  assert.equal(sent.response_format.json_schema.schema.properties.role_text.minLength, undefined);
  assert.deepEqual(sent.response_format.json_schema.schema.required, ['result', 'role_text']);
  assert.equal('ignored' in JSON.parse(sent.messages[1].content), false);
});

test('places selected historical turns between the system prompt and current structured request', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }));
  await execute({ role: role(), input: { goal: 'Current request' }, conversationMessages: [
    { role: 'user', content: 'Prior request' }, { role: 'assistant', content: 'Prior answer' },
  ], config: { json_retry_limit: 0 } });
  assert.deepEqual(sent.messages.map(({ role: messageRole, content }) => ({ role: messageRole,
    content: messageRole === 'user' && content.includes('Current request') ? 'CURRENT' : content })), [
    { role: 'system', content: `Prompt for researcher\n\n# GUI role result\nInclude a non-empty, user-readable \`role_text\` string describing the work performed or result. Whitespace-only text is invalid. Write it in the configured user output language.` },
    { role: 'user', content: 'Prior request' },
    { role: 'assistant', content: 'Prior answer' },
    { role: 'user', content: 'CURRENT' },
  ]);
});

test('conversation context filtering excludes hidden entries from the captured Completion payload', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }));
  const conversationMessages = getConversationContextMessages({ entries: [
    { kind: 'user_query', body: 'EXCLUDED_QUERY_SENTINEL', included_in_context: false,
      timestamp: '2026-01-01T00:00:00Z', response_candidates: [{ response_text: 'EXCLUDED_ANSWER_SENTINEL' }] },
    { kind: 'assistant_report', body: 'EXCLUDED_ANSWER_SENTINEL', included_in_context: false,
      timestamp: '2026-01-01T00:00:01Z' },
    { kind: 'user_query', body: 'Included earlier request', timestamp: '2026-01-01T00:00:02Z' },
    { kind: 'assistant_report', body: 'Included earlier answer', timestamp: '2026-01-01T00:00:03Z' },
    { kind: 'user_query', body: 'Current structured request', timestamp: '2026-01-01T00:00:04Z' },
  ] }, { history: [
    { role: 'reporter', timestamp: '2026-01-01T00:00:01Z', result: { response_text: 'EXCLUDED_ANSWER_SENTINEL' } },
  ] });
  await execute({ role: role(), input: { goal: 'Current structured request' }, conversationMessages,
    config: { json_retry_limit: 0 } });
  const payload = JSON.stringify(sent.messages);
  assert.doesNotMatch(payload, /EXCLUDED_(QUERY|ANSWER)_SENTINEL/u);
  assert.match(payload, /Included earlier request/u);
  assert.match(payload, /Included earlier answer/u);
  assert.match(payload, /Current structured request/u);
});

test('reports read-only role input and completion inspection events only to the explicit observer', async () => {
  const events = [];
  const execute = createRoleExecutionApplication(dependencies(async () => ({
    choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }],
  })));
  await execute({ role: role(), input: { goal: 'Inspect this request' }, phase: 'Research',
    config: { api_server: 'http://127.0.0.1:5001', generate_path: '/v1/chat/completions', model_id: 'synthetic-model' },
    onPromptInspectionEvent: (event) => events.push(event) });
  assert.deepEqual(events.map((event) => event.event_kind), ['role_input', 'completion_request']);
  assert.equal(events[0].phase, 'Research');
  assert.equal(events[0].messages[1].content.includes('Inspect this request'), true);
  assert.equal(events[1].endpoint, 'http://127.0.0.1:5001/v1/chat/completions');
  assert.equal(events[1].request.model, 'synthetic-model');
});

test('reports bounded tokenizer adapter input and measured result without endpoint credentials', async () => {
  const events = [];
  const execute = createRoleExecutionApplication(dependencies(async () => ({
    choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }],
  }), { countTokens: async () => 13 }));
  await execute({ role: role(), input: { goal: 'Inspect tokenizer request' }, phase: 'Research',
    config: { api_server: 'http://127.0.0.1:5001/?api_key=synthetic-secret', token_count_path: '/api/tokenize',
      protocol: 'koboldcpp', model_id: 'synthetic-model', override: { context_size: 8192, max_tokens: 256 } },
    onPromptInspectionEvent: (event) => events.push(event) });
  const tokenizerEvents = events.filter((event) => event.event_kind.startsWith('tokenizer_'));
  assert.deepEqual(tokenizerEvents.map((event) => event.event_kind), ['tokenizer_request', 'tokenizer_result']);
  assert.equal(tokenizerEvents[0].endpoint, 'http://127.0.0.1:5001/api/tokenize');
  assert.equal(JSON.stringify(tokenizerEvents).includes('synthetic-secret'), false);
  assert.equal(tokenizerEvents[0].request.kind, 'messages');
  assert.equal(tokenizerEvents[1].token_count, 13);
  assert.ok(tokenizerEvents[1].duration_ms >= 0);
});

test('attaches only the enabled components targeting the current workflow role', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }));
  await execute({
    role: role(), availableRoles: [role(), role({ id: 'reporter' })], input: { goal: 'Find facts' },
    config: { prompt_components: [
      { id: 'research-rules', name: 'Research rules', content: 'Cite the evidence.', order: 3, enabled: true, roles: ['researcher'] },
      { id: 'report-only', name: 'Report only', content: 'Use a short summary.', order: 1, enabled: true, roles: ['reporter'] },
    ] },
  });
  assert.match(sent.messages[0].content, /## Research rules\nCite the evidence\./);
  assert.doesNotMatch(sent.messages[0].content, /Use a short summary/);
});

test('injects the resolved work profile after shared prompts without changing the role contract', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }));
  await execute({ role: role(), input: { goal: 'Find facts' }, config: {
    agent_common_prompt: 'Project context.', agent_profile_prompt: '[作業プロフィール: Writer]\nUse concise language.',
  } });
  const system = sent.messages[0].content;
  assert.ok(system.indexOf('Project context.') < system.indexOf('[作業プロフィール: Writer]'));
  assert.match(system, /Use concise language\./u);
});

test('expands runtime macros in role prompt, shared prompt, profile, and selected components', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }, { resolveSystemPrompt: async () => 'Role for {{project}}/{{session}}/{{request}}' }));
  await execute({ role: role(), availableRoles: [role()], input: { goal: 'Inspect' }, config: {
    prompt_macro_context: { project: 'Project A', session: 'Session B', request: 'Request C', date: '2026-12-04', time: '09:00:00 +09:00' },
    agent_common_prompt: 'Date {{date}} / {{TIME}}.', agent_profile_prompt: 'For {{project}}',
    prompt_components: [{ id: 'rules', name: 'Rules', content: '{{request}} in {{session}}', order: 0, enabled: true, roles: [] }],
  } });
  assert.match(sent.messages[0].content, /Role for Project A\/Session B\/Request C/u);
  assert.match(sent.messages[0].content, /Date 2026-12-04 \/ 09:00:00 \+09:00\./u);
  assert.match(sent.messages[0].content, /For Project A/u);
  assert.match(sent.messages[0].content, /Request C in Session B/u);
});

test('rejects unsupported prompt macros before contacting Completion', async () => {
  let calls = 0;
  const execute = createRoleExecutionApplication(dependencies(async () => {
    calls += 1;
    return { choices: [{ message: { content: '{"result":"found","role_text":"調査しました"}' } }] };
  }));
  await assert.rejects(execute({ role: role(), input: { goal: 'Find facts' }, config: {
    agent_common_prompt: 'Hello {{char}}.',
  } }), /unsupported prompt macro/i);
  assert.equal(calls, 0);
});

test('retries malformed or schema-invalid output with feedback without mutating the initial input', async () => {
  const requests = [];
  let attempt = 0;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    requests.push(structuredClone(request));
    attempt += 1;
    return { choices: [{ message: { content: attempt === 1 ? '{"result":"ok","role_text":" "}'
      : '{"result":"ok","role_text":"valid"}' } }] };
  }));
  const input = { goal: 'Do research' };
  const result = await execute({ role: role(), input, conversationMessages: [{ role: 'user', content: 'Prior turn' }],
    config: { json_retry_limit: 1 } });
  assert.equal(result.role_text, 'valid');
  assert.deepEqual(input, { goal: 'Do research' });
  assert.equal(requests.length, 2);
  assert.equal(requests[1].messages[1].content, 'Prior turn');
  assert.match(requests[1].messages.at(-1).content, /Retry Instructions/);
  assert.match(requests[1].messages.at(-1).content, /role_text/);
});

test('retries Executor output after workspace safety validation and includes its rejection feedback', async () => {
  const requests = [];
  const validations = [];
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    requests.push(structuredClone(request));
    return { choices: [{ message: { content: requests.length === 1
      ? '{"result":"proposal","role_text":"変更案","file_changes":[{"path":"../outside.txt"}],"commands":[]}'
      : '{"result":"corrected","role_text":"修正案","file_changes":[],"commands":[]}' } }] };
  }));
  const executor = role({ id: 'executor', input_schema: { type: 'object', required: ['goal', 'user_output_language', 'internal_language'],
    properties: { goal: { type: 'string' }, user_output_language: { type: 'string' }, internal_language: { type: 'string' } }, additionalProperties: false },
  output_schema: { type: 'object', required: ['result', 'role_text', 'file_changes', 'commands'], properties: {
    result: { type: 'string' }, role_text: { type: 'string', minLength: 1 }, file_changes: { type: 'array', items: { type: 'object' } },
    commands: { type: 'array', items: { type: 'object' } },
  }, additionalProperties: false } });
  const result = await execute({ role: executor, input: { goal: 'Create a file inside the workspace.' }, config: { json_retry_limit: 1 },
    validateResult: async (candidate) => {
      validations.push(candidate.result);
      if (candidate.file_changes[0]?.path === '../outside.txt') {
        throw Object.assign(new Error('Workspace path escapes the assigned root.'), { code: 'UNSAFE_WORKSPACE_PATH' });
      }
    } });
  assert.equal(result.result, 'corrected');
  assert.deepEqual(validations, ['proposal', 'corrected']);
  assert.equal(requests.length, 2);
  assert.match(requests[1].messages[1].content, /UNSAFE_WORKSPACE_PATH/u);
  assert.match(requests[1].messages[1].content, /escapes the assigned root/u);
});

test('stops after the configured safety-validation retry count', async () => {
  let requests = 0;
  let validations = 0;
  const execute = createRoleExecutionApplication(dependencies(async () => {
    requests += 1;
    return { choices: [{ message: { content: '{"result":"proposal","role_text":"変更案"}' } }] };
  }));
  await assert.rejects(execute({ role: role(), input: { goal: 'Retry safely.' }, config: { json_retry_limit: 1 },
    validateResult: async () => { validations += 1; throw new Error('Safety validation rejected this output.'); } }),
  /Safety validation rejected this output/u);
  assert.equal(requests, 2);
  assert.equal(validations, 2);
});

test('does not call Completion when role input is invalid and rejects unknown roles', async () => {
  let calls = 0;
  const execute = createRoleExecutionApplication(dependencies(async () => { calls += 1; }));
  await assert.rejects(execute({ role: role(), input: {}, config: {} }), /required property/i);
  await assert.rejects(execute({ role: role({ id: 'unknown/role' }), input: { goal: 'x' }, config: {} }), /role/i);
  assert.equal(calls, 0);
});

test('fails after the configured retry count and does not return invalid role data', async () => {
  let calls = 0;
  const execute = createRoleExecutionApplication(dependencies(async () => {
    calls += 1;
    return { choices: [{ message: { content: '{"result":"ok","role_text":" "}' } }] };
  }));
  await assert.rejects(execute({ role: role(), input: { goal: 'x' }, config: { json_retry_limit: 2 } }), /role_text/i);
  assert.equal(calls, 3);
});

test('uses configured model parameters and bounds the retry policy', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
  }));
  await execute({
    role: role(), input: { goal: 'x' },
    config: { protocol: 'koboldcpp', model_id: 'local-model', thinking_enabled: true,
      override: { temperature: 0.7, max_tokens: 200 } },
  });
  assert.equal(sent.model, 'local-model');
  assert.equal(sent.temperature, 0.7);
  assert.equal(sent.max_tokens, 200);
  assert.deepEqual(sent.chat_template_kwargs, { enable_thinking: false });
  assert.equal(sent.reasoning_effort, 'none');
});

test('OpenAI-compatible role requests include the selected model and omit KoboldCpp-only fields', async () => {
  let sent;
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent = request;
    return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
  }));
  await execute({
    role: role(), input: { goal: 'Send a local request' },
    config: {
      protocol: 'openai-chat-completions', model_id: 'lmstudio/qwen3', json_retry_limit: 0,
      override: { max_tokens: 512, temperature: 0.2, top_p: 0.8, top_k: 40,
        repetition_penalty: 1.1, chat_template_kwargs: { enable_thinking: true }, reasoning_effort: 'high' },
    },
  });
  assert.equal(sent.model, 'lmstudio/qwen3');
  assert.equal(sent.max_tokens, 512);
  assert.equal(sent.temperature, 0.2);
  assert.equal(sent.top_p, 0.8);
  for (const field of ['top_k', 'repetition_penalty', 'chat_template_kwargs', 'reasoning_effort']) {
    assert.equal(Object.hasOwn(sent, field), false, `OpenAI-compatible request must omit ${field}`);
  }
});

function compressorRole() {
  return {
    id: 'context_compressor', purpose: 'Compress task context',
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['goal', 'context', 'constraints', 'latest_stage', 'results', 'target_tokens', 'user_output_language', 'internal_language'],
      properties: {
        goal: { type: 'string' }, context: { type: 'string' },
        constraints: { type: 'array', items: { type: 'string' } }, latest_stage: { type: 'string' },
        results: { type: 'object' }, target_tokens: { type: 'integer' },
        user_output_language: { type: 'string' }, internal_language: { type: 'string' },
      },
    },
    output_schema: {
      type: 'object', additionalProperties: false,
      required: ['result', 'role_text', 'compressed_context'],
      properties: { result: { type: 'string' }, role_text: { type: 'string' }, compressed_context: { type: 'string' } },
    },
  };
}

test('counts role input before sending and rejects an over-budget prompt before Completion', async () => {
  let countCalls = 0;
  let completionCalls = 0;
  const execute = createRoleExecutionApplication(dependencies(async () => {
    completionCalls += 1;
    return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
  }, { countTokens: async () => { countCalls += 1; return 150; } }));
  await assert.rejects(execute({ role: role(), input: { goal: 'x' }, config: {
    override: { context_size: 100, max_tokens: 10 }, context_compression: { enabled: false },
  } }), /context.*exceed/i);
  assert.equal(countCalls, 1);
  assert.equal(completionCalls, 0);
});

test('compresses oversized role input with the configured role and recounts before sending it', async () => {
  const counterValues = [150, 100, 70, 20, 50];
  const counted = [];
  const sent = [];
  const roles = [role(), compressorRole()];
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    sent.push(request);
    if (request.messages[0].content.includes('context_compressor')) {
      return { choices: [{ message: { content: JSON.stringify({ result: 'compressed', role_text: '縮約', compressed_context: 'short summary' }) } }] };
    }
    return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
  }, {
    countTokens: async (_config, value) => { counted.push(structuredClone(value)); return counterValues.shift(); },
  }));
  const result = await execute({ role: roles[0], availableRoles: roles,
    input: { goal: 'x', context: 'long context'.repeat(20) }, config: {
      override: { context_size: 100, max_tokens: 10 },
      context_compression: { enabled: true, role: 'context_compressor' },
    } });
  assert.equal(result.role_text, 'done');
  assert.equal(sent.length, 2);
  assert.equal(sent[0].messages[0].content.includes('context_compressor'), true);
  assert.equal(sent[1].messages[1].content, 'short summary');
  assert.equal(counted.length, 5);
});

test('recursively splits context when the compressor request itself exceeds the model budget', async () => {
  const sent = [];
  let activeCompletions = 0;
  let maximumActiveCompletions = 0;
  const roles = [role(), compressorRole()];
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    activeCompletions += 1;
    maximumActiveCompletions = Math.max(maximumActiveCompletions, activeCompletions);
    await new Promise((resolve) => setTimeout(resolve, 1));
    sent.push(request);
    if (request.messages[0].content.includes('context_compressor')) {
      const context = JSON.parse(request.messages[1].content).context;
      activeCompletions -= 1;
      return { choices: [{ message: { content: JSON.stringify({
        result: 'compressed', role_text: '縮約', compressed_context: `${context.slice(0, 40)}…`,
      }) } }] };
    }
    activeCompletions -= 1;
    return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
  }, {
    countTokens: async (_config, value) => Math.ceil((Array.isArray(value)
      ? value.map((message) => message.content).join('\n').length : value.length) / 4),
  }));
  const result = await execute({ role: roles[0], availableRoles: roles,
    input: { goal: 'x', context: 'long-context-'.repeat(160) }, config: {
      override: { context_size: 300, max_tokens: 20 },
      context_compression: { enabled: true, role: 'context_compressor' },
    } });
  assert.equal(result.role_text, 'done');
  assert.ok(sent.filter((request) => request.messages[0].content.includes('context_compressor')).length > 2);
  assert.equal(sent.at(-1).messages[0].content.includes('context_compressor'), false);
  assert.equal(maximumActiveCompletions, 1);
});

test('rejects recursive compression that does not reduce source tokens before the target Completion', async () => {
  let targetCompletions = 0;
  const roles = [role(), compressorRole()];
  const execute = createRoleExecutionApplication(dependencies(async (_config, request) => {
    if (!request.messages[0].content.includes('context_compressor')) {
      targetCompletions += 1;
      return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
    }
    const context = JSON.parse(request.messages[1].content).context;
    return { choices: [{ message: { content: JSON.stringify({
      result: 'unchanged', role_text: '未圧縮', compressed_context: context,
    }) } }] };
  }, {
    countTokens: async (_config, value) => Math.ceil((Array.isArray(value)
      ? value.map((message) => message.content).join('\n').length : value.length) / 4),
  }));
  await assert.rejects(execute({ role: roles[0], availableRoles: roles,
    input: { goal: 'x', context: 'unchanged-source-'.repeat(160) }, config: {
      override: { context_size: 300, max_tokens: 20 },
      context_compression: { enabled: true, role: 'context_compressor' },
    } }), /did not reduce/i);
  assert.equal(targetCompletions, 0);
});

test('fails closed when the tokenizer port is missing, fails, or returns an invalid count', async () => {
  let completionCalls = 0;
  const config = { override: { context_size: 100, max_tokens: 10 } };
  const missing = createRoleExecutionApplication(dependencies(async () => { completionCalls += 1; }));
  await assert.rejects(missing({ role: role(), input: { goal: 'x' }, config }), /token.*adapter/i);
  const failed = createRoleExecutionApplication(dependencies(async () => { completionCalls += 1; }, {
    countTokens: async () => { throw new Error('token endpoint unavailable'); },
  }));
  await assert.rejects(failed({ role: role(), input: { goal: 'x' }, config }), /token endpoint unavailable/);
  const malformed = createRoleExecutionApplication(dependencies(async () => { completionCalls += 1; }, {
    countTokens: async () => '100',
  }));
  await assert.rejects(malformed({ role: role(), input: { goal: 'x' }, config }), /token count/i);
  assert.equal(completionCalls, 0);
});

test('requires Reporter final answer text and accepts a valid JSON code fence', async () => {
  const reporter = role({ id: 'reporter', output_schema: {
    type: 'object', required: ['result', 'role_text', 'response_text'],
    properties: { result: { type: 'string' }, role_text: { type: 'string' }, response_text: { type: 'string' } },
    additionalProperties: false,
  } });
  const execute = createRoleExecutionApplication(dependencies(async () => ({ choices: [{ message: { content:
    '```json\n{"result":"ok","role_text":"報告","response_text":"回答"}\n```' } }] })));
  const result = await execute({ role: reporter, input: { goal: 'x' }, config: {} });
  assert.equal(result.response_text, '回答');
  const invalidReporter = createRoleExecutionApplication(dependencies(async () => ({ choices: [{ message: { content:
    '{"result":"ok","role_text":"報告","response_text":" "}' } }] })));
  await assert.rejects(invalidReporter({ role: reporter, input: { goal: 'x' }, config: {} }), /response_text/i);
});

test('rejects an invalid retry limit before sending any Completion request', async () => {
  let calls = 0;
  const execute = createRoleExecutionApplication(dependencies(async () => { calls += 1; }));
  await assert.rejects(execute({ role: role(), input: { goal: 'x' }, config: { json_retry_limit: -2 } }), /retry_limit/i);
  assert.equal(calls, 0);
});

test('retries deterministic role validation feedback and supports compact JSON input', async () => {
  const bodies = [];
  let calls = 0;
  const execute = createRoleExecutionApplication({
    ...dependencies(async (_config, request) => {
      bodies.push(request.messages[1].content);
      calls += 1;
      return { choices: [{ message: { content: '{"result":"ok","role_text":"done"}' } }] };
    }),
    validateOutput: (result) => {
      if (calls === 1) throw new TypeError('result requires source evidence');
      assert.equal(result.result, 'ok');
    },
  });
  await execute({ role: role(), input: { goal: 'x' }, config: { json_retry_limit: 1, json_pretty: false } });
  assert.equal(JSON.parse(bodies[0]).goal, 'x');
  assert.doesNotMatch(bodies[0], /\n/);
  assert.match(bodies[1], /source evidence/);
});

test('requires injected prompt and completion ports', () => {
  assert.throws(() => createRoleExecutionApplication({}), /resolveSystemPrompt/i);
  assert.throws(() => createRoleExecutionApplication({ resolveSystemPrompt: async () => 'prompt' }), /sendCompletion/i);
});
