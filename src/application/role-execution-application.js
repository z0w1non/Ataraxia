import { assertJsonSchema } from '../domain/json-schema-validation.js';
import { buildRolePromptComponentText } from '../domain/prompt-components.js';
import { expandPromptComponentMacros, expandPromptMacros } from '../domain/prompt-macros.js';
import { createPromptInspectionTokenCounter } from './prompt-inspection-application.js';
import { validateWorkspaceMedia } from '../domain/media-attachments.js';
import { isMarkdownCodeSyntaxComplete } from '../domain/markdown-document.js';
import { assertUserVisibleLanguage } from '../domain/user-visible-language.js';
import { normalizeSecurityReviewSummary } from '../domain/security-review-summary.js';
import { canUseSecurityReviewEvidenceLimitedFallback, createSecurityReviewEvidenceLimitedFallback,
  normalizeSecurityReviewEvidence, securityReviewEvidenceExcerpts } from '../domain/security-review-evidence.js';
import { modelRejectionCategory } from '../domain/model-rejection-category.js';
import { normalizeImproverPendingSummary } from '../domain/improver-summary.js';
import { assertResearcherEvidence } from '../domain/researcher-evidence.js';
import { normalizeVerifierCriterionEvidence } from '../domain/verifier-output-schema.js';

const roleIdPattern = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const diagnosticValidationCodes = new Set(['VERIFIER_CRITERION_EVIDENCE_MISSING', 'MODEL_RESPONSE_EMPTY',
  'MODEL_RESPONSE_TOO_LARGE', 'MODEL_RESPONSE_INVALID_FENCE', 'MODEL_RESPONSE_INVALID_JSON', 'MODEL_RESPONSE_NOT_OBJECT',
  'SECURITY_REVIEW_EVIDENCE', 'SECURITY_REVIEW_QUOTE', 'SECURITY_REVIEW_OBSERVED_CONDITION',
  'SECURITY_REVIEW_CONDITION', 'SECURITY_REVIEW_STATUS', 'SECURITY_REVIEW_LIKELIHOOD',
  'SECURITY_REVIEW_LIKELIHOOD_QUOTE', 'SECURITY_REVIEW_RISK_LEVEL', 'SECURITY_REVIEW_CONDITIONAL_ACTION',
  'SECURITY_REVIEW_CODE_FORMAT', 'SECURITY_REVIEW_UNSUPPORTED_SURFACE', 'SECURITY_REVIEW_OBSERVED_REQUIRED',
  'SECURITY_REVIEW_FORMAT_QUOTE', 'SECURITY_REVIEW_FORMAT_STATEMENT', 'SECURITY_REVIEW_FORMAT_CONDITION',
  'SECURITY_REVIEW_FORMAT_SUMMARY', 'SECURITY_REVIEW_FORMAT_ACTION',
  'SECURITY_REVIEW_MITIGATION_REQUIRED', 'SECURITY_REVIEW_ACTION_TYPE',
  'REPORTER_SECURITY_LABEL', 'REPORTER_SECURITY_RISK', 'REPORTER_SECURITY_FINDING', 'REPORTER_SECURITY_LIKELIHOOD']);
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

function addRetryInstruction(content, instruction) {
  if (typeof content === 'string') return `${content}\n\n${instruction}`;
  if (!Array.isArray(content) || content[0]?.type !== 'text' || typeof content[0].text !== 'string') {
    throw new TypeError('Multimodal role input has no leading text part.');
  }
  content[0].text += `\n\n${instruction}`;
  return content;
}

function multimodalContent(text, media) {
  if (media.length === 0) return text;
  const parts = [{ type: 'text', text }];
  for (const attachment of media) {
    if (attachment.mime_type.startsWith('image/')) {
      parts.push({ type: 'image_url', image_url: { url: `data:${attachment.mime_type};base64,${attachment.data_base64}` } });
      continue;
    }
    const format = attachment.mime_type === 'audio/wav' ? 'wav'
      : attachment.mime_type === 'audio/mpeg' ? 'mp3' : attachment.mime_type === 'audio/flac' ? 'flac' : null;
    if (!format) throw new TypeError('Workspace media MIME type is unsupported.');
    parts.push({ type: 'input_audio', input_audio: { data: attachment.data_base64, format } });
  }
  return parts;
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
  if (typeof text !== 'string' || !text.trim()) throw Object.assign(new TypeError('Model response is empty.'), { code: 'MODEL_RESPONSE_EMPTY' });
  if (new TextEncoder().encode(text).byteLength > 1_048_576) throw Object.assign(new RangeError('Model response exceeds the 1 MiB safety limit.'), { code: 'MODEL_RESPONSE_TOO_LARGE' });
  let normalized = text;
  const fenced = normalized.match(/^\s*```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenced) normalized = fenced[1];
  else if (/^\s*```/.test(normalized)) throw Object.assign(new TypeError('Model response contains an invalid JSON code fence.'), { code: 'MODEL_RESPONSE_INVALID_FENCE' });
  let result;
  try { result = JSON.parse(normalized); } catch { throw Object.assign(new TypeError('Model response is not valid JSON.'), { code: 'MODEL_RESPONSE_INVALID_JSON' }); }
  if (result === null || typeof result !== 'object' || Array.isArray(result)) {
    throw Object.assign(new TypeError('Model response must be a JSON object.'), { code: 'MODEL_RESPONSE_NOT_OBJECT' });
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

export function createRoleExecutionApplication({ resolveSystemPrompt, sendCompletion, countTokens, monotonicNow, validateOutput = () => {} } = {}) {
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
      const sourceContent = typeof message.content === 'string' ? message.content : JSON.stringify(message.content);
      const sourceTokens = validateTokenCount(await countTokenPort(structuredClone(config), sourceContent));
      const targetTokens = Math.max(64, sourceTokens - (requiredTokens - budget.contextSize) - 128);
      const compressedResult = await executeRole({
        role: structuredClone(compressorRole),
        input: {
          goal: `Compress the input for role '${role.id}' so the request fits its context window.`,
          context: sourceContent,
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
      if (Array.isArray(message.content)) {
        const retainedMediaParts = message.content.slice(1);
        message.content = [{ type: 'text', text: compressed }, ...retainedMediaParts];
      } else message.content = compressed;
      attempt += 1;
    }
    throw new RangeError('Role context compression exhausted.');
  }

  executeRole = async function executeRole({ role, input, config = {}, outputSchema = role?.output_schema, conversationMessages = [], workspaceMedia = [],
    trailingUserMessage,
    availableRoles = [role], contextCompressionDepth = 0, validateResult, createFallbackResult, phase = role?.id,
    onPromptInspectionEvent, onValidationRejection, signal } = {}) {
    if (signal !== undefined && !(signal instanceof AbortSignal)) throw new TypeError('Role signal must be an AbortSignal.');
    signal?.throwIfAborted();
    requireRole(role);
    if (config === null || typeof config !== 'object' || Array.isArray(config)) {
      throw new TypeError('Role execution configuration must be an object.');
    }
    if (!Array.isArray(availableRoles)) throw new TypeError('Available workflow roles must be an array.');
    if (!Array.isArray(workspaceMedia)) throw new TypeError('Workspace media must be an array.');
    const validatedMedia = workspaceMedia.map((item) => {
      if (typeof item?.mime_type !== 'string') throw new TypeError('Workspace media MIME type is required.');
      const kind = item.mime_type.startsWith('image/') ? 'image' : 'audio';
      const capability = Array.isArray(config.input_media_types) && config.input_media_types.includes(kind);
      if (!capability) throw Object.assign(new Error(`The active model profile does not accept ${kind} input.`), { code: 'MODEL_MEDIA_UNSUPPORTED' });
      return validateWorkspaceMedia(item, kind);
    });
    if (!Array.isArray(conversationMessages) || conversationMessages.some((message) => !message
        || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string')) {
      throw new TypeError('Role conversation messages are invalid.');
    }
    if (trailingUserMessage !== undefined && (typeof trailingUserMessage !== 'string' || !trailingUserMessage.trim())) {
      throw new TypeError('Trailing user message must be non-empty text.');
    }
    if (validateResult !== undefined && typeof validateResult !== 'function') {
      throw new TypeError('Role result validator must be a function.');
    }
    if (createFallbackResult !== undefined && typeof createFallbackResult !== 'function') {
      throw new TypeError('Role fallback factory must be a function.');
    }
    if (onValidationRejection !== undefined && typeof onValidationRejection !== 'function') {
      throw new TypeError('Validation rejection observer must be a function.');
    }
    if (onPromptInspectionEvent !== undefined && typeof onPromptInspectionEvent !== 'function') {
      throw new TypeError('Prompt inspection observer must be a function.');
    }
    const inspect = (event) => {
      if (!onPromptInspectionEvent) return;
      try { onPromptInspectionEvent(structuredClone(event)); } catch { /* Inspection must not affect workflow execution. */ }
    };
    const observedCountTokens = typeof countTokens === 'function'
      ? createPromptInspectionTokenCounter({ countTokens, onPromptInspectionEvent, now: monotonicNow })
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
    const evidenceQuotes = role.id === 'security_reviewer' ? securityReviewEvidenceExcerpts(projectedInput) : null;
    if (evidenceQuotes?.length) {
      systemPrompt += '\nFor evidence_quote, copy an exact source excerpt or use the corresponding ID from available_evidence_quotes. IDs are resolved to the supplied source text. Select only evidence supporting the finding.';
    }
    if (role.id === 'reporter') {
      systemPrompt += '\nAlso include `response_text` containing the final answer for the user. This is the last role in the workflow.';
    }
    const messages = [
      { role: 'system', content: systemPrompt },
      ...structuredClone(conversationMessages),
      { role: 'user', content: multimodalContent(userContent(evidenceQuotes?.length
        ? { ...projectedInput, available_evidence_quotes: evidenceQuotes } : projectedInput, config), validatedMedia) },
      ...(trailingUserMessage === undefined ? [] : [{ role: 'user', content: trailingUserMessage }]),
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
  let reporterEvidenceRejections = 0;
  let retryMessage = '';
    while (true) {
      const requestMessages = structuredClone(messages);
      if (retryMessage) requestMessages.at(-1).content = addRetryInstruction(requestMessages.at(-1).content, retryMessage);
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
      signal?.throwIfAborted();
      const response = signal ? await sendCompletion(config, request, { signal }) : await sendCompletion(config, request);
      signal?.throwIfAborted();
      let validationStage = 'model_response';
      try {
        let result = parseModelResponse(response);
        validationStage = 'output_schema';
        const legacyVerifierEvidence = role.id === 'verifier' && Array.isArray(result.evidence)
          && outputSchema.properties?.evidence?.type === 'object';
        assertJsonSchema(result, legacyVerifierEvidence ? role.output_schema : outputSchema);
        if (role.id === 'verifier') {
          result = normalizeVerifierCriterionEvidence(result);
          assertJsonSchema(result, role.output_schema);
        }
        if (role.id === 'security_reviewer') {
          validationStage = 'role_summary';
          result = normalizeSecurityReviewEvidence(result, projectedInput, projectedInput.user_output_language);
          result = normalizeSecurityReviewSummary(result, projectedInput.user_output_language);
          assertJsonSchema(result, outputSchema);
        }
        if (role.id === 'improver') {
          result = normalizeImproverPendingSummary(result, config.user_output_language ?? 'Japanese');
          assertJsonSchema(result, outputSchema);
        }
        if (role.id === 'researcher') {
          validationStage = 'researcher_findings';
          assertResearcherEvidence(result, input.goal);
        }
        validationStage = 'role_summary';
        if (typeof result.role_text !== 'string' || !result.role_text.trim()) {
          throw new TypeError('$.role_text: value must contain readable text.');
        }
        assertUserVisibleLanguage(result, projectedInput.user_output_language, role.id);
        validationStage = 'reporter_answer';
        if (role.id === 'reporter' && (typeof result.response_text !== 'string' || !result.response_text.trim())) {
          throw new TypeError('$.response_text: Reporter must provide a non-empty final answer.');
        }
        validationStage = 'reporter_markdown';
        if (role.id === 'reporter' && !isMarkdownCodeSyntaxComplete(result.response_text)) {
          throw Object.assign(new TypeError('$.response_text: Reporter answer contains incomplete Markdown code syntax.'), {
            code: 'REPORTER_MARKDOWN_INCOMPLETE_CODE',
          });
        }
        validationStage = 'role_contract';
        await validateOutput(structuredClone(result), structuredClone(role));
        if (validateResult) {
          validationStage = 'workflow_policy';
          const validation = await validateResult(structuredClone(result));
          if (validation && typeof validation === 'object' && validation.normalizedResult) {
            result = structuredClone(validation.normalizedResult);
            validationStage = 'normalized_output_schema';
            assertJsonSchema(result, outputSchema);
            validationStage = 'role_contract';
            await validateOutput(structuredClone(result), structuredClone(role));
          }
        }
        return result;
      } catch (error) {
        if (role.id === 'reporter' && ['REPORTER_VERIFICATION_SCOPE', 'REPORTER_SECURITY_EVIDENCE'].includes(error?.code)) {
          reporterEvidenceRejections += 1;
        }
        inspect({ ...inspectionContext, event_kind: 'validation_rejection', validation_stage: validationStage, attempt });
        if (onValidationRejection) {
          const category = modelRejectionCategory(role.id, validationStage, error);
          const diagnosticCode = error?.diagnosticCode;
          const validationCode = diagnosticValidationCodes.has(diagnosticCode) ? diagnosticCode : error?.code;
          const criterionIds = error?.code === 'VERIFIER_CRITERION_EVIDENCE_MISSING' && Array.isArray(error.criterionIds)
            ? error.criterionIds.filter((id) => typeof id === 'string'
              && (/^(?:request|plan)-criterion-\d+$/u.test(id) || id === 'invalid-evidence')).slice(0, 32) : undefined;
          try { onValidationRejection({ category, attempt, validationStage,
            ...(diagnosticValidationCodes.has(validationCode) || /^(?:EXECUTOR|ARTIFACT|WORKSPACE)_[A-Z0-9_]{1,60}$/u.test(error?.code ?? '')
              ? { validationCode } : {}),
            ...(Number.isSafeInteger(error?.expectedCount) ? { expectedCount: error.expectedCount } : {}),
            ...(Number.isSafeInteger(error?.actualCount) ? { actualCount: error.actualCount } : {}),
            ...(Number.isSafeInteger(error?.duplicateCount) ? { duplicateCount: error.duplicateCount } : {}),
            ...(criterionIds ? { criterionIds } : {}) }); } catch { /* Diagnostics must not affect execution. */ }
        }
        if (limit !== -1 && attempt >= limit) {
          if (role.id === 'reporter' && reporterEvidenceRejections >= 2 && createFallbackResult && validateResult
              && ['REPORTER_VERIFICATION_SCOPE', 'REPORTER_SECURITY_EVIDENCE'].includes(error?.code)) {
            const fallback = await createFallbackResult();
            if (fallback) {
              signal?.throwIfAborted();
              assertJsonSchema(fallback, outputSchema);
              await validateOutput(structuredClone(fallback), structuredClone(role));
              const validation = await validateResult(structuredClone(fallback));
              const result = validation?.normalizedResult ?? fallback;
              assertJsonSchema(result, outputSchema);
              await validateOutput(structuredClone(result), structuredClone(role));
              return structuredClone(result);
            }
          }
          if (role.id === 'security_reviewer' && error?.code === 'SECURITY_REVIEW_UNSUPPORTED_SURFACE'
              && canUseSecurityReviewEvidenceLimitedFallback(projectedInput)) {
            const fallback = createSecurityReviewEvidenceLimitedFallback(projectedInput, projectedInput.user_output_language);
            assertJsonSchema(fallback, outputSchema);
            await validateOutput(structuredClone(fallback), structuredClone(role));
            if (validateResult) {
              const validation = await validateResult(structuredClone(fallback));
              if (validation?.normalizedResult) {
                assertJsonSchema(validation.normalizedResult, outputSchema);
                await validateOutput(structuredClone(validation.normalizedResult), structuredClone(role));
                return structuredClone(validation.normalizedResult);
              }
            }
            return fallback;
          }
          throw error;
        }
        const code = typeof error?.code === 'string' && /^[A-Z0-9_-]{1,64}$/u.test(error.code) ? ` (${error.code})` : '';
        const feedback = typeof error?.message === 'string' ? error.message.slice(0, 2048) : 'The result failed local validation.';
        const securityCorrections = {
          SECURITY_REVIEW_FORMAT_QUOTE: 'Choose a shorter exact source excerpt without unmatched Markdown delimiters. Copy it verbatim; do not add backticks around the excerpt.',
          SECURITY_REVIEW_FORMAT_ACTION: 'Write each action in plain text without backticks or Markdown delimiters. Preserve identifier spelling and return a complete action.',
          SECURITY_REVIEW_QUOTE: 'For each evidence_quote, copy a short excerpt verbatim from the supplied source, preserving its original language and punctuation. Copy source code exactly. Never translate or paraphrase the quote; explain it separately in the statement.',
          SECURITY_REVIEW_LIKELIHOOD: 'Remove probability claims unless the source explicitly supplies likelihood evidence.',
          SECURITY_REVIEW_LIKELIHOOD_QUOTE: 'Copy likelihood_quote verbatim from the supplied source or leave it empty and remove the likelihood claim.',
          SECURITY_REVIEW_CONDITION: 'For conditional findings state the specific unverified prerequisite in condition. Use observed with an empty condition only for directly evidenced behavior.',
          SECURITY_REVIEW_OBSERVED_CONDITION: 'Separate directly observed behavior from unverified deployment conditions. An observed finding must have an empty condition.',
          SECURITY_REVIEW_CONDITIONAL_ACTION: 'Use verify actions for unconfirmed prerequisites. Reserve mitigate for directly observed issues.',
          SECURITY_REVIEW_RISK_LEVEL: 'A medium or higher risk level requires at least one directly observed finding. Separate behavior shown by supplied code from unknown deployment conditions. For a directly evidenced finding use status observed, an exact source quote, and an empty condition. If no such finding is supported, use low or none and request verification of the unknowns.',
          SECURITY_REVIEW_CODE_FORMAT: 'Close all inline code spans and fenced code blocks in findings, actions, and summaries.',
          SECURITY_REVIEW_UNSUPPORTED_SURFACE: 'Omit attack classes without implementation evidence. Request missing code or configuration with a verify action.',
          SECURITY_REVIEW_OBSERVED_REQUIRED: 'Report directly evidenced path escape as an observed finding with an exact source quote.',
          SECURITY_REVIEW_MITIGATION_REQUIRED: 'Include a mitigate action for the directly evidenced operation. Keep unverified permissions in a separate verify action.',
          SECURITY_REVIEW_ACTION_TYPE: 'Classify proposed control changes as mitigate. Use verify only to request or inspect evidence.',
        };
        const correction = role.id === 'verifier' && error?.code === 'VERIFIER_CRITERION_EVIDENCE_MISSING'
          ? 'Use every ID in required_verification_criteria exactly once in the evidence array. Each entry must start with [ID] using the actual ID, followed by the concrete observation. If the evidence cannot establish a criterion, set verified to false and describe the gap. Never invent observations.'
          : role.id === 'executor' && error?.code === 'WORKSPACE_PATCH_INVALID'
          ? 'For a complete file replacement use replace with count 0 and a nonempty lines array as the only operation. Use one string per line. Do not mix replace with retain, delete, or insert.'
          : role.id === 'executor' && ['ARTIFACT_CHANGE_COUNT_INVALID', 'ARTIFACT_CHANGE_DUPLICATE_PATH', 'ARTIFACT_PATH_MISSING'].includes(error?.code)
            ? 'Return one file_changes entry for each unique required_artifact_paths value exactly once, matching required_artifact_actions. Do not duplicate paths or add other paths.'
          : role.id === 'researcher' && error?.code === 'RESEARCHER_DUPLICATE_FINDING'
          ? 'Remove repeated findings and keep each finding distinct.'
          : role.id === 'researcher' && error?.code === 'RESEARCHER_SUMMARY_ONLY'
            ? 'Provide actual findings that answer the request. Do not classify the request or select a role.'
          : role.id === 'security_reviewer' ? (securityCorrections[error?.diagnosticCode] ?? securityCorrections[error?.code])
          : role.id === 'reporter' && error?.code === 'REPORTER_SECURITY_EVIDENCE'
            ? 'State the recorded risk level and copy one recorded finding statement or required action exactly into the answer. Include the Security Reviewer context. Do not add unsupported likelihood claims.'
          : role.id === 'reporter' && error?.code === 'REPORTER_ANSWER_PLACEHOLDER'
            ? 'Give the concrete answer directly. If the user asks why, explain the cause or governing rule without circular reasoning.' : '';
        retryMessage = `# Retry Instructions\nYour previous response failed JSON parsing, output schema validation, or local result validation. Validation feedback${code}: ${feedback}${correction ? '\n' + correction : ''}\nCorrect the reported issue and regenerate the complete response. Return only a JSON object that satisfies the required fields, types, and allowed values.`;
        attempt += 1;
      }
    }
  };
  return executeRole;
}
