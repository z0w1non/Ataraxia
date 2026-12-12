import { assertJsonSchema } from '../domain/json-schema-validation.js';
import { buildRolePromptComponentText } from '../domain/prompt-components.js';
import { expandPromptComponentMacros, expandPromptMacros } from '../domain/prompt-macros.js';
import { createPromptInspectionTokenCounter } from './prompt-inspection-application.js';

const roleIdPattern = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const guiResultInstruction = '# GUI role result\nInclude a non-empty, user-readable `role_text` string describing the work performed or result. Whitespace-only text is invalid. Write it in the configured user output language.';

function requireRole(role) {
  if (!role || typeof role !== 'object' || !roleIdPattern.test(role.id ?? '')
      || typeof role.purpose !== 'string' || !role.purpose.trim()
      || !role.input_schema || !role.output_schema) {
    throw new TypeError('A valid role definition with input and output schemas is required.');
  }
}

function roleInput(role, input, config) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Role input must be an object.');
  }
  const properties = role.input_schema.properties;
  if (!properties || typeof properties !== 'object' || Array.isArray(properties)) {
    throw new TypeError('Role input schema must define properties.');
  }
  const source = {
    ...input,
    user_output_language: typeof config.user_output_language === 'string' && config.user_output_language.trim()
      ? config.user_output_language : 'Japanese',
    internal_language: 'English',
  };
  const selected = Object.fromEntries(Object.keys(properties)
    .filter((name) => Object.hasOwn(source, name))
    .map((name) => [name, structuredClone(source[name])]));
  assertJsonSchema(selected, role.input_schema);
  return selected;
}

function formatMarkdown(value, indent = 0) {
  const prefix = ' '.repeat(indent);
  if (value === null || value === undefined) return `${prefix}(not available)`;
  if (Array.isArray(value)) return value.map((item) => `${prefix}- ${formatMarkdown(item).trim()}`).join('\n');
  if (typeof value === 'object') {
    return Object.entries(value).map(([key, item]) => `${prefix}${indent === 0 ? '##' : '###'} ${key}\n${formatMarkdown(item, indent + 2)}`).join('\n\n');
  }
  return `${prefix}${String(value)}`;
}

function userContent(value, config) {
  const format = typeof config.llm_input_format === 'string' ? config.llm_input_format.toLowerCase() : 'json';
  if (format === 'json') {
    const indent = Number.isInteger(config.json_indent) ? config.json_indent : 2;
    if (indent < 0 || indent > 8) throw new RangeError('json_indent must be between 0 and 8.');
    return JSON.stringify(value, null, config.json_pretty === false ? 0 : indent);
  }
  if (format === 'markdown') return formatMarkdown(value);
  throw new TypeError(`Unsupported model input format: ${format}`);
}

function koboldCompatibleSchema(schema) {
  const copy = structuredClone(schema);
  const removeTextConstraints = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(removeTextConstraints); return; }
    delete node.minLength;
    delete node.maxLength;
    delete node.pattern;
    Object.values(node).forEach(removeTextConstraints);
  };
  removeTextConstraints(copy);
  return copy;
}

function parseModelResponse(response) {
  let text = response?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' && typeof response?.text === 'string') text = response.text;
  if (typeof text !== 'string' || !text.trim()) throw new TypeError('Model response is empty.');
  if (new TextEncoder().encode(text).byteLength > 1_048_576) throw new RangeError('Model response exceeds the 1 MiB safety limit.');
  let normalized = text;
  const fenced = normalized.match(/^\s*```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenced) normalized = fenced[1];
  else if (/^\s*```/.test(normalized)) throw new TypeError('Model response contains an invalid JSON code fence.');
  let result;
  try { result = JSON.parse(normalized); } catch { throw new TypeError('Model response is not valid JSON.'); }
  if (result === null || typeof result !== 'object' || Array.isArray(result)) {
    throw new TypeError('Model response must be a JSON object.');
  }
  return result;
}

function completionRequest(config, role, messages, responseFormat, attempt) {
  const protocol = typeof config.protocol === 'string' ? config.protocol : 'koboldcpp';
  const request = { messages, stream: false, response_format: responseFormat };
  const allowedParameters = new Set(['max_tokens', 'max_completion_tokens', 'temperature', 'top_p', 'presence_penalty', 'frequency_penalty', 'stop']);
  if (config.override && typeof config.override === 'object' && !Array.isArray(config.override)) {
    for (const [key, value] of Object.entries(config.override)) {
      if (protocol === 'koboldcpp' || allowedParameters.has(key)) request[key] = structuredClone(value);
    }
  }
  const schemaConstrained = responseFormat.type === 'json_schema';
  if (protocol === 'koboldcpp') {
    request.chat_template_kwargs = { enable_thinking: schemaConstrained ? false : config.thinking_enabled === true };
    if (schemaConstrained) request.reasoning_effort = 'none';
  }
  if (typeof config.model_id === 'string' && config.model_id.trim()) request.model = config.model_id;
  if (attempt > 0 && typeof request.temperature === 'number' && request.temperature > 0.2) request.temperature = 0.2;
  if (role.id === 'security_reviewer' && Number.isSafeInteger(request.max_tokens) && request.max_tokens > 1024) request.max_tokens = 1024;
  return request;
}

function retryLimit(config) {
  const limit = config.json_retry_limit ?? 0;
  if (!Number.isSafeInteger(limit) || limit < -1) throw new RangeError('json_retry_limit must be -1 or a non-negative integer.');
  return limit;
}

function getContextBudget(config) {
  const override = config.override;
  if (override === undefined) return null;
  if (override === null || typeof override !== 'object' || Array.isArray(override)) {
    throw new TypeError('Role execution model parameters must be an object.');
  }
  if (override.context_size === undefined) return null;
  const contextSize = override.context_size;
  const responseTokens = override.max_tokens ?? override.max_completion_tokens;
  if (!Number.isSafeInteger(contextSize) || contextSize < 1
      || !Number.isSafeInteger(responseTokens) || responseTokens < 1) {
    throw new RangeError('Role context size and response token budget must be positive integers.');
  }
  return { contextSize, responseTokens };
}

function validateTokenCount(count) {
  if (!Number.isSafeInteger(count) || count < 0 || count > 2_147_483_647) {
    throw new TypeError('Token count adapter returned an invalid count.');
  }
  return count;
}

async function splitTextByTokenCount(text, config, countTokens) {
  const boundaries = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)]
    .map((segment) => segment.index);
  if (boundaries.length < 2) throw new RangeError('Context is too small to split safely.');
  const totalTokens = validateTokenCount(await countTokens(structuredClone(config), text));
  if (totalTokens < 2) throw new RangeError('Context has too few tokens to split safely.');
  const target = Math.floor(totalTokens / 2);
  let low = 1;
  let high = boundaries.length - 1;
  let below;
  let above;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const index = boundaries[middle];
    const tokens = validateTokenCount(await countTokens(structuredClone(config), text.slice(0, index)));
    if (tokens <= target) { below = { index, tokens }; low = middle + 1; }
    else { above = { index, tokens }; high = middle - 1; }
  }
  const candidates = [below, above].filter(Boolean);
  candidates.sort((left, right) => Math.abs(left.tokens - target) - Math.abs(right.tokens - target));
  let splitIndex = candidates[0]?.index ?? 0;
  while (splitIndex > 0 && /\s/u.test(text[splitIndex - 1])) splitIndex -= 1;
  if (splitIndex <= 0 || splitIndex >= text.length) throw new RangeError('Context could not be split at a safe boundary.');
  const left = text.slice(0, splitIndex);
  return { left, right: text.slice(splitIndex), totalTokens };
}

export function createRoleExecutionApplication({ resolveSystemPrompt, sendCompletion, countTokens, validateOutput = () => {} } = {}) {
  if (typeof resolveSystemPrompt !== 'function') throw new TypeError('Role execution requires resolveSystemPrompt.');
  if (typeof sendCompletion !== 'function') throw new TypeError('Role execution requires sendCompletion.');
  if (countTokens !== undefined && typeof countTokens !== 'function') throw new TypeError('Role execution countTokens must be a function.');
  if (typeof validateOutput !== 'function') throw new TypeError('Role execution validateOutput must be a function.');

  let executeRole;
  async function fitMessages({ messages, role, config, availableRoles, budget, input, contextCompressionDepth, countTokenPort = countTokens }) {
    if (!budget) return messages;
    if (typeof countTokenPort !== 'function') throw new TypeError('Role context budget requires a token count adapter.');
    let attempt = 0;
    while (true) {
      const promptTokens = validateTokenCount(await countTokenPort(structuredClone(config), structuredClone(messages)));
      const requiredTokens = promptTokens + budget.responseTokens;
      if (requiredTokens <= budget.contextSize) return messages;
      if (attempt >= 3) throw new RangeError(`Role context compression exhausted: ${requiredTokens} tokens are required for a ${budget.contextSize}-token context.`);
      const compression = config.context_compression;
      const compressorId = compression?.role;
      if (compression?.enabled !== true || typeof compressorId !== 'string' || !compressorId.trim()) {
        throw new RangeError(`Role context exceeds its ${budget.contextSize}-token limit.`);
      }
      const compressorRole = availableRoles.find((candidate) => candidate?.id === compressorId);
      if (!compressorRole) throw new TypeError(`Configured context compressor role '${compressorId}' is unavailable.`);
      const message = messages.at(-1);
      if (!message || typeof message.content !== 'string' || !message.content.trim()) {
        throw new TypeError('Role context compression requires a textual user message.');
      }
      if (role.id === compressorId) {
        if (!Number.isSafeInteger(contextCompressionDepth) || contextCompressionDepth >= 12
            || typeof input?.context !== 'string' || !input.context.trim()) {
          throw new RangeError('Context compressor could not reduce its request within the recursion limit.');
        }
        const split = await splitTextByTokenCount(input.context, config, countTokenPort);
        const halfTarget = Math.max(64, Math.floor(input.target_tokens / 2));
        const first = await executeRole({
          role: structuredClone(compressorRole),
          input: { ...structuredClone(input), context: split.left, target_tokens: halfTarget },
          config: structuredClone(config), availableRoles, contextCompressionDepth: contextCompressionDepth + 1,
        });
        const second = await executeRole({
          role: structuredClone(compressorRole),
          input: { ...structuredClone(input), context: split.right, target_tokens: halfTarget },
          config: structuredClone(config), availableRoles, contextCompressionDepth: contextCompressionDepth + 1,
        });
        if (typeof first.compressed_context !== 'string' || !first.compressed_context.trim()
            || typeof second.compressed_context !== 'string' || !second.compressed_context.trim()) {
          throw new TypeError('Context compressor returned empty text for a split input.');
        }
        const mergedContext = `${first.compressed_context}\n\n${second.compressed_context}`;
        const mergedTokens = validateTokenCount(await countTokenPort(structuredClone(config), mergedContext));
        if (mergedTokens >= split.totalTokens) throw new RangeError('Recursive context compression did not reduce the token count.');
        const mergedInput = roleInput(role, { ...structuredClone(input), context: mergedContext }, config);
        message.content = userContent(mergedInput, config);
        contextCompressionDepth += 1;
        continue;
      }
      const sourceTokens = validateTokenCount(await countTokenPort(structuredClone(config), message.content));
      const targetTokens = Math.max(64, sourceTokens - (requiredTokens - budget.contextSize) - 128);
      const compressedResult = await executeRole({
        role: structuredClone(compressorRole),
        input: {
          goal: `Compress the input for role '${role.id}' so the request fits its context window.`,
          context: message.content,
          constraints: ['Preserve facts, requirements, decisions, and recent details.'],
          latest_stage: role.id,
          results: {},
          target_tokens: targetTokens,
          user_output_language: config.user_output_language ?? 'Japanese',
          internal_language: 'English',
        },
        config: structuredClone(config),
        availableRoles,
        contextCompressionDepth: 0,
      });
      const compressed = compressedResult.compressed_context;
      if (typeof compressed !== 'string' || !compressed.trim()) throw new TypeError('Context compressor returned empty text.');
      const compressedTokens = validateTokenCount(await countTokenPort(structuredClone(config), compressed));
      if (compressedTokens >= sourceTokens) throw new RangeError('Context compression did not reduce the token count.');
      message.content = compressed;
      attempt += 1;
    }
    throw new RangeError('Role context compression exhausted.');
  }

  executeRole = async function executeRole({ role, input, config = {}, outputSchema = role?.output_schema, conversationMessages = [],
    availableRoles = [role], contextCompressionDepth = 0, validateResult, phase = role?.id,
    onPromptInspectionEvent } = {}) {
    requireRole(role);
    if (config === null || typeof config !== 'object' || Array.isArray(config)) {
      throw new TypeError('Role execution configuration must be an object.');
    }
    if (!Array.isArray(availableRoles)) throw new TypeError('Available workflow roles must be an array.');
    if (!Array.isArray(conversationMessages) || conversationMessages.some((message) => !message
        || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
      throw new TypeError('Role conversation messages are invalid.');
    }
    if (validateResult !== undefined && typeof validateResult !== 'function') {
      throw new TypeError('Role result validator must be a function.');
    }
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    const inspect = (event) => {
      if (!onPromptInspectionEvent) return;
      try { onPromptInspectionEvent(structuredClone(event)); } catch { /* Inspection must not affect workflow execution. */ }
    };
    const observedCountTokens = typeof countTokens === 'function'
      ? createPromptInspectionTokenCounter({ countTokens, onPromptInspectionEvent })
      : undefined;
    const countTokenPort = observedCountTokens
      ? (countConfig, value) => observedCountTokens(countConfig, value, {
        phase: typeof phase === 'string' && phase.trim() ? phase : role.id, role: role.id,
      })
      : undefined;
    const limit = retryLimit(config);
    const budget = getContextBudget(config);
    const projectedInput = roleInput(role, input, config);
    let systemPrompt = await resolveSystemPrompt(structuredClone(role));
    if (typeof systemPrompt !== 'string' || !systemPrompt.trim()) systemPrompt = role.purpose;
    const macroContext = config.prompt_macro_context ?? { project: '', session: '', request: '', date: '', time: '' };
    systemPrompt = expandPromptMacros(systemPrompt, macroContext);
    if (typeof config.agent_common_prompt === 'string' && config.agent_common_prompt.trim()) {
      systemPrompt += `\n\n${expandPromptMacros(config.agent_common_prompt, macroContext)}`;
    }
    if (typeof config.agent_profile_prompt === 'string' && config.agent_profile_prompt.trim()) {
      systemPrompt += `\n\n${expandPromptMacros(config.agent_profile_prompt, macroContext)}`;
    }
    const expandedComponents = expandPromptComponentMacros(config.prompt_components ?? [], macroContext);
    const promptComponents = buildRolePromptComponentText({ components: expandedComponents, roleId: role.id,
      availableRoleIds: availableRoles.map((availableRole) => availableRole?.id).filter((id) => typeof id === 'string') });
    if (promptComponents) systemPrompt += `\n\n${promptComponents}`;
    systemPrompt += `\n\n${guiResultInstruction}`;
    if (role.id === 'reporter') {
      systemPrompt += '\nAlso include `response_text` containing the final answer for the user. This is the last role in the workflow.';
    }
    const messages = [
      { role: 'system', content: systemPrompt },
      ...structuredClone(conversationMessages),
      { role: 'user', content: userContent(projectedInput, config) },
    ];
    const responseFormat = {
      type: 'json_schema',
      json_schema: {
        name: `${role.id.slice(0, 50)}_response`,
        strict: true,
        schema: koboldCompatibleSchema(outputSchema),
      },
    };
    let attempt = 0;
    let retryMessage = '';
    while (true) {
      const requestMessages = structuredClone(messages);
      if (retryMessage) requestMessages.at(-1).content += `\n\n${retryMessage}`;
      await fitMessages({ messages: requestMessages, role, config, availableRoles, budget, input,
        contextCompressionDepth, countTokenPort });
      const request = completionRequest(config, role, requestMessages, responseFormat, attempt);
      const inspectionContext = { schema_version: 1, phase: typeof phase === 'string' && phase.trim() ? phase : role.id, role: role.id };
      inspect({ ...inspectionContext, event_kind: 'role_input', messages: requestMessages, response_format: responseFormat });
      let endpoint = '';
      try {
        const base = new URL(config.api_server);
        if (['http:', 'https:'].includes(base.protocol) && !base.username && !base.password) {
          base.search = '';
          base.hash = '';
          const requestUrl = new URL(config.generate_path, base);
          requestUrl.search = '';
          requestUrl.hash = '';
          endpoint = requestUrl.href;
        }
      } catch { /* A transport-invalid endpoint is omitted from inspection. */ }
      if (endpoint) inspect({ ...inspectionContext, event_kind: 'completion_request', endpoint, attempt, request });
      const response = await sendCompletion(config, request);
      try {
        const result = parseModelResponse(response);
        assertJsonSchema(result, outputSchema);
        if (typeof result.role_text !== 'string' || !result.role_text.trim()) {
          throw new TypeError('$.role_text: value must contain readable text.');
        }
        if (role.id === 'reporter' && (typeof result.response_text !== 'string' || !result.response_text.trim())) {
          throw new TypeError('$.response_text: Reporter must provide a non-empty final answer.');
        }
        await validateOutput(structuredClone(result), structuredClone(role));
        if (validateResult) await validateResult(structuredClone(result));
        return result;
      } catch (error) {
        if (limit !== -1 && attempt >= limit) throw error;
        const code = typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code) ? ` (${error.code})` : '';
        const feedback = typeof error?.message === 'string' ? error.message.slice(0, 2048) : 'The result failed local validation.';
        retryMessage = `# Retry Instructions\nYour previous response failed JSON parsing, output schema validation, or local result validation. Validation feedback${code}: ${feedback}\nCorrect the reported issue and regenerate the complete response. Return only a JSON object that satisfies the required fields, types, and allowed values.`;
        attempt += 1;
      }
    }
  };
  return executeRole;
}
