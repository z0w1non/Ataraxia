import { utf8ByteLength } from './utf8-byte-length.js';

const EVENT_KINDS = new Set(['role_input', 'completion_request', 'tokenizer_request', 'tokenizer_result',
  'validation_rejection', 'capture_status']);
const VALIDATION_STAGES = new Set(['model_response', 'output_schema', 'role_summary', 'reporter_answer',
  'reporter_markdown', 'role_contract', 'workflow_policy', 'normalized_output_schema']);
const ROLES = new Set(['system', 'user', 'assistant', 'tool']);
const FORBIDDEN_KEYS = /^(?:authorization|proxy-authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|password|secret|headers)$/iu;
const MAXIMUM_EVENT_BYTES = 512 * 1024;
const MAXIMUM_CAPTURE_BYTES = 4 * 1024 * 1024;

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'PROMPT_INSPECTION_EVENT_INVALID' });
}

function containsForbiddenKey(value, depth = 0) {
  if (depth > 64) return true;
  if (Array.isArray(value)) return value.some((item) => containsForbiddenKey(item, depth + 1));
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, item]) => FORBIDDEN_KEYS.test(key) || containsForbiddenKey(item, depth + 1));
}

function requireText(value, label, maximum = 256) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum) throw invalid(`${label} is invalid.`);
}

export function validatePromptInspectionEvent(event, { maximumBytes = MAXIMUM_EVENT_BYTES } = {}) {
  if (!event || typeof event !== 'object' || Array.isArray(event) || event.schema_version !== 1
      || !EVENT_KINDS.has(event.event_kind) || containsForbiddenKey(event)) throw invalid('Prompt inspection event header is invalid.');
  requireText(event.phase, 'Prompt inspection phase');
  requireText(event.role, 'Prompt inspection role', 64);
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(event.role)) throw invalid('Prompt inspection role identifier is invalid.');
  if (event.event_kind === 'role_input') {
    if (!Array.isArray(event.messages) || event.messages.length < 1 || event.messages.length > 64
        || event.messages.some((message) => !message || typeof message !== 'object' || Array.isArray(message)
          || !ROLES.has(message.role) || !Object.hasOwn(message, 'content'))
        || !event.response_format || typeof event.response_format !== 'object' || Array.isArray(event.response_format)) {
      throw invalid('Prompt inspection role input is invalid.');
    }
  } else if (event.event_kind === 'completion_request') {
    requireText(event.endpoint, 'Completion endpoint', 4096);
    if (!Number.isSafeInteger(event.attempt) || event.attempt < 0 || !event.request || typeof event.request !== 'object' || Array.isArray(event.request)) {
      throw invalid('Prompt inspection completion request is invalid.');
    }
  } else if (event.event_kind === 'tokenizer_request') {
    requireText(event.endpoint, 'Tokenizer endpoint', 4096);
    requireText(event.protocol, 'Tokenizer protocol', 64);
    if (!event.request || typeof event.request !== 'object' || Array.isArray(event.request)) throw invalid('Prompt inspection tokenizer request is invalid.');
    if (event.transport !== undefined && (!['http', 'lmstudio-sdk', 'llama-cpp'].includes(event.transport)
        || !['prompt', 'messages'].includes(event.input_kind))) throw invalid('Prompt inspection tokenizer transport is invalid.');
    if (event.transport === 'http' && (event.input_kind === 'prompt' ? typeof event.request.prompt !== 'string'
      : !Array.isArray(event.request.messages))) throw invalid('Prompt inspection tokenizer HTTP body is invalid.');
    if (event.transport === 'lmstudio-sdk' && (typeof event.request.model_id !== 'string'
        || (event.input_kind === 'prompt' ? typeof event.request.input !== 'string' : !Array.isArray(event.request.input)))) {
      throw invalid('Prompt inspection tokenizer SDK input is invalid.');
    }
    if (event.transport === 'llama-cpp' && (event.input_kind === 'prompt'
      ? typeof event.request.content !== 'string' || event.request.add_special !== true || event.request.parse_special !== true
      : !Array.isArray(event.request.messages))) throw invalid('Prompt inspection llama.cpp input is invalid.');
  } else if (event.event_kind === 'tokenizer_result') {
    if (!['prompt', 'messages'].includes(event.kind) || !Number.isSafeInteger(event.token_count) || event.token_count < 0
        || event.token_count > 10_000_000 || !Number.isSafeInteger(event.duration_ms) || event.duration_ms < 0 || event.duration_ms > 604_800_000) {
      throw invalid('Prompt inspection tokenizer result is invalid.');
    }
  } else if (event.event_kind === 'validation_rejection') {
    const allowedKeys = new Set(['schema_version', 'event_kind', 'phase', 'role', 'validation_stage', 'attempt']);
    if (Object.keys(event).some((key) => !allowedKeys.has(key)) || !VALIDATION_STAGES.has(event.validation_stage)
        || !Number.isSafeInteger(event.attempt) || event.attempt < 0) {
      throw invalid('Prompt inspection validation rejection is invalid.');
    }
  } else if (event.role !== 'prompt_inspector' || !Number.isSafeInteger(event.omitted_events) || event.omitted_events < 1
      || !Number.isSafeInteger(event.maximum_bytes) || event.maximum_bytes < 1
      || (event.omitted_event_kinds !== undefined && (!event.omitted_event_kinds || typeof event.omitted_event_kinds !== 'object'
        || Array.isArray(event.omitted_event_kinds) || Object.entries(event.omitted_event_kinds).some(([kind, count]) =>
          !EVENT_KINDS.has(kind) || kind === 'capture_status' || !Number.isSafeInteger(count) || count < 1)))
      || (event.omitted_reasons !== undefined && (!event.omitted_reasons || typeof event.omitted_reasons !== 'object'
        || Array.isArray(event.omitted_reasons) || Object.entries(event.omitted_reasons).some(([reason, count]) =>
          !['event_invalid', 'event_too_large', 'capture_limit'].includes(reason) || !Number.isSafeInteger(count) || count < 1)))) {
    throw invalid('Prompt inspection status event is invalid.');
  }

  const copy = structuredClone(event);
  const byteLength = utf8ByteLength(JSON.stringify(copy));
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || maximumBytes > MAXIMUM_EVENT_BYTES || byteLength > maximumBytes) {
    throw Object.assign(new RangeError('Prompt inspection event exceeds its size limit.'), { code: 'PROMPT_INSPECTION_EVENT_TOO_LARGE' });
  }
  return copy;
}

export function createPromptInspectionCapture({ enabled = false, maximumBytes = MAXIMUM_CAPTURE_BYTES,
  eventMaximumBytes = MAXIMUM_EVENT_BYTES } = {}) {
  if (typeof enabled !== 'boolean' || !Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || maximumBytes > MAXIMUM_CAPTURE_BYTES
      || !Number.isSafeInteger(eventMaximumBytes) || eventMaximumBytes < 1 || eventMaximumBytes > MAXIMUM_EVENT_BYTES) {
    throw new RangeError('Prompt inspection capture limits are invalid.');
  }
  const events = [];
  let byteLength = 0;
  let omitted = 0;
  const omittedEventKinds = {};
  const omittedReasons = {};
  let finished;
  return Object.freeze({
    record(event) {
      if (!enabled || finished) return false;
      let copy;
      try { copy = validatePromptInspectionEvent(event, { maximumBytes: eventMaximumBytes }); }
      catch (error) {
        omitted += 1;
        const kind = typeof event?.event_kind === 'string' && EVENT_KINDS.has(event.event_kind) && event.event_kind !== 'capture_status'
          ? event.event_kind : null;
        if (kind) omittedEventKinds[kind] = (omittedEventKinds[kind] ?? 0) + 1;
        const reason = error?.code === 'PROMPT_INSPECTION_EVENT_TOO_LARGE' ? 'event_too_large' : 'event_invalid';
        omittedReasons[reason] = (omittedReasons[reason] ?? 0) + 1;
        return false;
      }
      const eventBytes = utf8ByteLength(JSON.stringify(copy)) + 1;
      if (byteLength + eventBytes > maximumBytes) {
        omitted += 1;
        omittedEventKinds[copy.event_kind] = (omittedEventKinds[copy.event_kind] ?? 0) + 1;
        omittedReasons.capture_limit = (omittedReasons.capture_limit ?? 0) + 1;
        return false;
      }
      events.push(copy);
      byteLength += eventBytes;
      return true;
    },
    finish() {
      if (finished) return structuredClone(finished);
      if (enabled && omitted > 0) {
        const status = { schema_version: 1, event_kind: 'capture_status', phase: 'Capture', role: 'prompt_inspector',
          omitted_events: omitted, maximum_bytes: maximumBytes,
          omitted_event_kinds: structuredClone(omittedEventKinds), omitted_reasons: structuredClone(omittedReasons) };
        const statusBytes = utf8ByteLength(JSON.stringify(status)) + 1;
        if (byteLength + statusBytes <= maximumBytes) { events.push(status); byteLength += statusBytes; }
      }
      finished = structuredClone(events);
      return structuredClone(finished);
    },
    get byteLength() { return byteLength; },
  });
}

export function formatPromptInspection(events) {
  if (!Array.isArray(events)) throw new TypeError('Prompt inspection events must be an array.');
  const lines = [];
  const groups = new Set();
  for (const source of events) {
    const event = validatePromptInspectionEvent(source);
    if (event.event_kind === 'capture_status') {
      const kinds = Object.entries(event.omitted_event_kinds ?? {}).map(([kind, count]) => `${kind}: ${count}件`).join('、');
      const reasons = Object.entries(event.omitted_reasons ?? {}).map(([reason, count]) => `${reason}: ${count}件`).join('、');
      lines.push(`注意: ${event.omitted_events}件のイベントを省略しました（捕捉上限 ${event.maximum_bytes} bytes）。`,
        ...(kinds ? [`省略イベント種別: ${kinds}`] : []), ...(reasons ? [`省略理由: ${reasons}`] : []));
      continue;
    }
    const group = `${event.phase} / ${event.role}`;
    if (!groups.has(group)) { groups.add(group); lines.push(`工程: ${event.phase}    ロール: ${event.role}`); }
    if (event.event_kind === 'validation_rejection') {
      lines.push(`検証拒否: ${event.validation_stage}（試行${event.attempt + 1}）`);
      continue;
    }
    if (event.event_kind === 'tokenizer_result') {
      lines.push(`Tokenizer計測結果: ${event.token_count} tokens（${event.duration_ms} ms、入力形式: ${event.kind}）`);
      continue;
    }
    const label = { role_input: '入力メッセージと応答形式', completion_request: 'Completion要求（送信直前）',
      tokenizer_request: event.transport === 'llama-cpp' ? 'llama.cpp トークン化入力'
        : event.transport === 'lmstudio-sdk' ? 'LM Studio SDK入力'
        : `Tokenizer要求（${event.protocol}、送信直前）` }[event.event_kind];
    lines.push(`--- ${label} ---`, JSON.stringify(event, null, 2));
  }
  return lines.join('\n');
}
