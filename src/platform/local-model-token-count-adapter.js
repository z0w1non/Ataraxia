import { createTokenizerHttpBody } from '../domain/tokenizer-request.js';
import { createKoboldCppChatTemplatePreparation } from './koboldcpp-chat-template.js';
import { setTimeout as wait } from 'node:timers/promises';

const tokenFields = new Set(['value', 'count', 'tokens']);
const tokenFormats = new Set(['messages', 'lmstudio-sdk', 'llama-cpp']);
const endpointPathPattern = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/;

function resolveProfile(config) {
  if (!config || typeof config !== 'object' || typeof config.api_server !== 'string') {
    throw new TypeError('Token counting requires a local model configuration.');
  }
  let base;
  try { base = new URL(config.api_server); } catch { throw new TypeError('Token counting server URL is invalid.'); }
  const host = base.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const octets = host.split('.');
  const ipv4Loopback = octets.length === 4 && octets.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
    && Number(octets[0]) === 127;
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.pathname !== '/'
      || base.search || base.hash || !(host === 'localhost' || host.endsWith('.localhost') || host === '::1' || ipv4Loopback)) {
    throw new TypeError('Token counting is restricted to an absolute loopback HTTP(S) URL.');
  }
  const protocol = config.protocol ?? 'koboldcpp';
  const modelId = config.model_id ?? '';
  const tokenPath = config.token_count_path ?? '/api/extra/tokencount';
  const tokenFormat = config.token_count_request_format ?? 'messages';
  const tokenField = config.token_count_response_field ?? 'value';
  if (!['koboldcpp', 'openai-chat-completions'].includes(protocol)
      || typeof modelId !== 'string' || modelId.length > 128
      || !tokenFormats.has(tokenFormat) || !tokenFields.has(tokenField)) {
    throw new TypeError('Token counting model or tokenizer contract is invalid.');
  }
  if (typeof tokenPath !== 'string' || !endpointPathPattern.test(tokenPath) || tokenPath.startsWith('//')
      || tokenPath.split('/').some((part) => part === '..')) throw new TypeError('Token count endpoint path is invalid.');
  if (tokenFormat === 'lmstudio-sdk' && (protocol !== 'openai-chat-completions'
      || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(modelId))) {
    throw new TypeError('LM Studio tokenizer requires an OpenAI profile and explicit model ID.');
  }
  if (tokenFormat === 'llama-cpp' && (protocol !== 'openai-chat-completions'
      || tokenPath !== '/tokenize' || tokenField !== 'tokens')) {
    throw new TypeError('llama.cpp tokenizer contract requires OpenAI protocol, /tokenize and tokens.');
  }
  const port = Number(base.port || (base.protocol === 'https:' ? 443 : 80));
  return {
    host: base.hostname, port, protocol, model_id: modelId, token_count_path: tokenPath,
    token_count_request_format: tokenFormat, token_count_response_field: tokenField,
  };
}

async function readResponse(response, maximumBytes, field) {
  if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') {
    throw new TypeError('Token counting transport returned an invalid response.');
  }
  if (!response.ok) throw new Error(`Token counting service returned HTTP ${response.status}.`);
  if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|\s*$)/i.test(response.headers.get('content-type') ?? '')) {
    throw new TypeError('Token counting service returned non-JSON content.');
  }
  const contentLength = response.headers.get('content-length');
  if (contentLength !== null && (!/^\d+$/.test(contentLength) || Number(contentLength) > maximumBytes)) {
    throw new RangeError('Token counting response exceeds the size limit.');
  }
  let text;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maximumBytes) {
          await reader.cancel();
          throw new RangeError('Token counting response exceeds the size limit.');
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } else {
    text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maximumBytes) throw new RangeError('Token counting response exceeds the size limit.');
  }
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new TypeError('Token counting service returned invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !Object.hasOwn(parsed, field)) {
    throw new TypeError('Token counting response is missing the configured count field.');
  }
  if (field === 'prompt') {
    if (typeof parsed.prompt !== 'string') throw new TypeError('Local chat template returned an invalid prompt.');
    return parsed.prompt;
  }
  const raw = parsed[field];
  const count = field === 'tokens' && Array.isArray(raw) ? raw.length : raw;
  if (!Number.isSafeInteger(count) || count < 0 || count > 2_147_483_647) {
    throw new TypeError('Token counting response contains an invalid count.');
  }
  return count;
}

function sleep(milliseconds, { signal } = {}) {
  return wait(milliseconds, undefined, { signal });
}

export function createLocalModelTokenCountAdapter({
  fetchImpl = globalThis.fetch, tokenizeWithSdk, timeoutMs = 15_000,
  maxResponseBytes = 1_048_576, sleepImpl = sleep,
} = {}) {
  if (typeof fetchImpl !== 'function' || typeof sleepImpl !== 'function') {
    throw new TypeError('Token count adapter requires fetch and sleep ports.');
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000) throw new RangeError('Token count timeout is invalid.');
  if (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > 1_048_576) {
    throw new RangeError('Token count response size limit is invalid.');
  }
  const prepareChat = createKoboldCppChatTemplatePreparation({ fetchImpl });
  return async function countTokens(config, value, { signal, rawText = false } = {}) {
    signal?.throwIfAborted();
    if (typeof rawText !== 'boolean' || (rawText && typeof value !== 'string')) {
      throw new TypeError('Raw text counting requires a string.');
    }
    const profile = resolveProfile(config);
    if (typeof value !== 'string' && (!Array.isArray(value) || value.length < 1 || value.length > 128
        || value.some((message) => !message || typeof message.role !== 'string' || !message.role.trim()
          || typeof message.content !== 'string'))) {
      throw new TypeError('Token count input must be text or a bounded message array.');
    }
    if (typeof value === 'string' && value.length > 8_388_608) throw new RangeError('Token count input exceeds 8 MiB.');
    if (profile.token_count_request_format === 'lmstudio-sdk') {
      if (typeof tokenizeWithSdk !== 'function') throw new TypeError('LM Studio SDK token counter is unavailable.');
      return tokenizeWithSdk(profile, value, 60_000, { signal });
    }
    const post = async (path, body, field) => {
      const endpoint = new URL(path, config.api_server).href;
      const serializedBody = JSON.stringify(body);
      if (Buffer.byteLength(serializedBody, 'utf8') > 8_388_608) throw new RangeError('Token count request exceeds 8 MiB.');
      let failure;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        signal?.throwIfAborted();
        try {
          const timeout = AbortSignal.timeout(timeoutMs);
          const response = await fetchImpl(endpoint, {
            method: 'POST',
            headers: { accept: 'application/json', 'content-type': 'application/json; charset=utf-8' },
            body: serializedBody, redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
          });
          return await readResponse(response, maxResponseBytes, field);
        } catch (error) {
          signal?.throwIfAborted();
          failure = error;
          if (error instanceof TypeError || error instanceof RangeError) throw error;
          if (attempt < 2) await sleepImpl(attempt === 0 ? 200 : 500, { signal });
        }
      }
      throw new Error('Local token count request failed after three attempts.', { cause: failure });
    };
    if (profile.token_count_request_format === 'llama-cpp') {
      const prompt = typeof value === 'string' ? value : await post('/apply-template', { messages: value }, 'prompt');
      return post('/tokenize', { content: prompt, add_special: !rawText, parse_special: !rawText }, 'tokens');
    }
    const prepared = profile.protocol === 'koboldcpp' && Array.isArray(value)
      && value.some(message => message.role === 'system')
      ? (await prepareChat({ ...config, generate_path: config.generate_path ?? '/v1/chat/completions' }, { messages: value }, { signal })).messages
      : value;
    signal?.throwIfAborted();
    return post(profile.token_count_path, createTokenizerHttpBody(prepared), profile.token_count_response_field);
  };
}
