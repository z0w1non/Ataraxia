import { createLocalModelTokenCountAdapter } from './local-model-token-count-adapter.js';

const pathPattern = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/;
const tokenFields = new Set(['value', 'count', 'tokens']);
const tokenFormats = new Set(['messages', 'lmstudio-sdk', 'llama-cpp']);

function isLoopback(host) {
  const normalized = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === 'localhost' || normalized.endsWith('.localhost') || normalized === '::1') return true;
  const octets = normalized.split('.');
  return octets.length === 4 && octets.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)
    && Number(octets[0]) === 127;
}

function endpoint(profile, path, name) {
  if (typeof path !== 'string' || !pathPattern.test(path) || path.startsWith('//')
      || path.split('/').some((part) => part === '..')) throw new TypeError(`Model ${name} endpoint is invalid.`);
  const host = profile.host.includes(':') && !profile.host.startsWith('[') ? `[${profile.host}]` : profile.host;
  return new URL(path, `http://${host}:${profile.port}`).href;
}

export async function readLocalModelJson(response, maxBytes) {
  if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') {
    throw new TypeError('Local model returned an invalid response.');
  }
  if (!response.ok) throw new Error(`Local model returned HTTP ${response.status}.`);
  if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|\s*$)/i.test(response.headers.get('content-type') ?? '')) {
    throw new TypeError('Local model returned a non-JSON response.');
  }
  const declared = response.headers.get('content-length');
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) {
    throw new RangeError('Local model response exceeds the diagnostic size limit.');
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
        if (size > maxBytes) {
          await reader.cancel();
          throw new RangeError('Local model response exceeds the diagnostic size limit.');
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch { throw new TypeError('Local model response is not valid UTF-8.'); }
  } else {
    text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new RangeError('Local model response exceeds the diagnostic size limit.');
  }
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new TypeError('Local model returned invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TypeError('Local model response must be an object.');
  return parsed;
}

function tokenCount(response, field) {
  if (!Object.hasOwn(response, field)) throw new TypeError('Local tokenizer response is missing its configured count field.');
  const value = response[field];
  const count = field === 'tokens' && Array.isArray(value) ? value.length : value;
  if (!Number.isSafeInteger(count) || count < 0 || count > 2_147_483_647) {
    throw new TypeError('Local tokenizer response contains an invalid token count.');
  }
  return count;
}

function validateEmbeddings(response) {
  if (!Array.isArray(response.data) || response.data.length !== 1) throw new TypeError('Local embedding response must contain one vector.');
  const vector = response.data[0]?.embedding;
  if (response.data[0]?.index !== 0 || !Array.isArray(vector) || vector.length < 1 || vector.length > 65_536
      || vector.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
    throw new TypeError('Local embedding response contains an invalid vector.');
  }
}

export function createLocalModelDiagnosticAdapter({
  fetchImpl = globalThis.fetch, tokenizeWithSdk, timeoutMs = 5_000, sdkTimeoutMs = 60_000, maxResponseBytes = 65_536,
} = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Local model diagnostics require fetch.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 10_000) throw new RangeError('Diagnostic timeout must be 1 to 10000 ms.');
  if (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > 1_048_576) throw new RangeError('Diagnostic response limit is invalid.');
  if (!Number.isSafeInteger(sdkTimeoutMs) || sdkTimeoutMs < 1 || sdkTimeoutMs > 60_000) throw new RangeError('SDK diagnostic timeout is invalid.');

  return async function diagnoseProfile(profile) {
    if (!profile || typeof profile !== 'object' || typeof profile.host !== 'string' || !isLoopback(profile.host)
        || !Number.isSafeInteger(profile.port) || profile.port < 1 || profile.port > 65_535) {
      throw new TypeError('Model diagnostics are restricted to a valid loopback profile.');
    }
    if (typeof profile.model_id !== 'string' || profile.model_id.length > 128
        || (profile.model_id && !/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(profile.model_id))) {
      throw new TypeError('Model diagnostic ID is invalid.');
    }
    const tokenPath = profile.token_count_path ?? '/api/extra/tokencount';
    const tokenFormat = profile.token_count_request_format ?? 'messages';
    const tokenField = profile.token_count_response_field ?? 'value';
    if (!tokenFormats.has(tokenFormat) || !tokenFields.has(tokenField)) throw new TypeError('Model tokenizer contract is invalid.');
    if (tokenFormat === 'lmstudio-sdk' && (profile.protocol !== 'openai-chat-completions'
        || !profile.model_id || typeof tokenizeWithSdk !== 'function')) {
      throw new TypeError('LM Studio SDK tokenizer diagnostics require an explicit model and SDK adapter.');
    }

    const base = `http://${profile.host.includes(':') && !profile.host.startsWith('[') ? `[${profile.host}]` : profile.host}:${profile.port}`;
    const request = async (url, method, body) => {
      const response = await fetchImpl(url, {
        method, headers: { accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json; charset=utf-8' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
      });
      return readLocalModelJson(response, maxResponseBytes);
    };
    const models = await request(new URL('/v1/models', base), 'GET');
    if (!Array.isArray(models.data) || models.data.length < 1 || models.data.length > 1024
        || models.data.some((entry) => !entry || typeof entry.id !== 'string' || !entry.id.trim())) {
      throw new TypeError('Local models endpoint returned an invalid model list.');
    }
    const modelIds = models.data.map((entry) => entry.id);
    const modelAvailable = !profile.model_id || modelIds.includes(profile.model_id);
    if (!modelAvailable) throw new Error('Configured model is not available from the local models endpoint.');

    const messages = [{ role: 'user', content: 'Ataraxia connection diagnostic' }];
    let count;
    if (tokenFormat === 'lmstudio-sdk') {
      count = await tokenizeWithSdk(profile, messages, sdkTimeoutMs);
      count = tokenCount({ [tokenField]: count }, tokenField);
    } else if (tokenFormat === 'llama-cpp') {
      const countTokens = createLocalModelTokenCountAdapter({ fetchImpl, timeoutMs, maxResponseBytes });
      count = await countTokens({ api_server: base, protocol: profile.protocol, token_count_path: tokenPath,
        token_count_request_format: tokenFormat, token_count_response_field: tokenField }, messages);
    } else {
      const response = await request(endpoint(profile, tokenPath, 'tokenizer'), 'POST', { messages });
      count = tokenCount(response, tokenField);
    }

    const embeddingModelId = profile.embedding_model_id ?? '';
    if (embeddingModelId) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(embeddingModelId)) throw new TypeError('Embedding model ID is invalid.');
      const path = profile.embedding_path ?? '/v1/embeddings';
      const embedded = await request(endpoint(profile, path, 'embedding'), 'POST', {
        model: embeddingModelId, input: ['Ataraxia local embedding connection diagnostic'],
      });
      validateEmbeddings(embedded);
    }
    return {
      success: true, protocol: profile.protocol ?? 'koboldcpp', model_count: modelIds.length,
      model_available: modelAvailable, model_id: profile.model_id, token_count: count,
      embedding_model_id: embeddingModelId,
    };
  };
}
