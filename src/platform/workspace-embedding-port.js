const endpointPattern = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/u;

function unavailable(cause) {
  return Object.assign(new Error('Local workspace embedding service is unavailable.', { cause }), {
    code: 'WORKSPACE_EMBEDDING_UNAVAILABLE',
  });
}

function isLoopback(host) {
  const normalized = host.toLowerCase().replace(/^\[|\]$/gu, '');
  if (normalized === 'localhost' || normalized.endsWith('.localhost') || normalized === '::1') return true;
  const octets = normalized.split('.');
  return octets.length === 4 && octets.every((part) => /^\d{1,3}$/u.test(part) && Number(part) <= 255)
    && Number(octets[0]) === 127;
}

function validateProfile(profile) {
  if (!profile || typeof profile !== 'object' || typeof profile.host !== 'string' || !isLoopback(profile.host)
      || !Number.isSafeInteger(profile.port) || profile.port < 1 || profile.port > 65_535) {
    throw new TypeError('Workspace embeddings are restricted to a valid loopback profile.');
  }
  if (typeof profile.embedding_model_id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/u.test(profile.embedding_model_id)) {
    throw new TypeError('Workspace embedding model ID is invalid.');
  }
  const endpoint = profile.embedding_path ?? '/v1/embeddings';
  if (typeof endpoint !== 'string' || !endpointPattern.test(endpoint) || endpoint.startsWith('//')
      || endpoint.split('/').some((part) => part === '..')) throw new TypeError('Workspace embedding endpoint is invalid.');
  const host = profile.host.includes(':') && !profile.host.startsWith('[') ? `[${profile.host}]` : profile.host;
  return new URL(endpoint, `http://${host}:${profile.port}`).href;
}

async function readJson(response, maximumBytes) {
  if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') {
    throw new TypeError('Workspace embedding service returned an invalid response.');
  }
  if (!response.ok) throw new Error(`Workspace embedding service returned HTTP ${response.status}.`);
  if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
    throw new TypeError('Workspace embedding service returned a non-JSON response.');
  }
  const declared = response.headers.get('content-length');
  if (declared !== null && (!/^\d+$/u.test(declared) || Number(declared) > maximumBytes)) {
    await response.body?.cancel();
    throw new RangeError('Workspace embedding response exceeds its size limit.');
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
        if (size > maximumBytes) { await reader.cancel(); throw new RangeError('Workspace embedding response exceeds its size limit.'); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } else {
    text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maximumBytes) throw new RangeError('Workspace embedding response exceeds its size limit.');
  }
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new TypeError('Workspace embedding service returned invalid JSON.'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TypeError('Workspace embedding response must be an object.');
  return parsed;
}

function validateBatch(response, expectedCount) {
  if (!Array.isArray(response.data) || response.data.length !== expectedCount) {
    throw new TypeError('Workspace embedding response must contain one vector per input.');
  }
  const vectors = new Array(expectedCount);
  let dimension;
  for (const item of response.data) {
    if (!Number.isSafeInteger(item?.index) || item.index < 0 || item.index >= expectedCount || vectors[item.index]
        || !Array.isArray(item.embedding) || item.embedding.length < 1 || item.embedding.length > 65_536
        || item.embedding.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
      throw new TypeError('Workspace embedding response contains an invalid vector or index.');
    }
    dimension ??= item.embedding.length;
    if (item.embedding.length !== dimension) throw new TypeError('Workspace embedding response vectors do not share one dimension.');
    vectors[item.index] = [...item.embedding];
  }
  return vectors;
}

export function createWorkspaceEmbeddingPort({ fetchImpl = globalThis.fetch, timeoutMs = 30_000, maximumResponseBytes = 8_388_608 } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Workspace embedding port requires fetch.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000
      || !Number.isSafeInteger(maximumResponseBytes) || maximumResponseBytes < 1 || maximumResponseBytes > 16_777_216) {
    throw new RangeError('Workspace embedding transport limits are invalid.');
  }
  return async function embedWorkspaceTexts(profile, texts, { signal } = {}) {
    const url = validateProfile(profile);
    if (signal !== undefined && (typeof signal.aborted !== 'boolean' || typeof signal.addEventListener !== 'function'
        || typeof signal.throwIfAborted !== 'function')) {
      throw new TypeError('Workspace embedding cancellation signal is invalid.');
    }
    signal?.throwIfAborted();
    if (!Array.isArray(texts) || texts.length < 1 || texts.length > 4097
        || texts.some((text) => typeof text !== 'string' || !text.trim() || text.length > 16_384)) {
      throw new RangeError('Workspace embedding inputs must contain 1 to 4,097 nonempty texts of at most 16,384 characters.');
    }
    const vectors = [];
    let dimension;
    for (let offset = 0; offset < texts.length; offset += 32) {
      signal?.throwIfAborted();
      const batch = texts.slice(offset, offset + 32);
      const timeoutSignal = AbortSignal.timeout(timeoutMs);
      let response;
      try {
        response = await fetchImpl(url, {
          method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8', accept: 'application/json' },
          body: JSON.stringify({ model: profile.embedding_model_id, input: batch }), redirect: 'error',
          signal: signal ? AbortSignal.any([timeoutSignal, signal]) : timeoutSignal,
        });
      } catch (error) {
        signal?.throwIfAborted();
        throw unavailable(error);
      }
      signal?.throwIfAborted();
      if ([429, 502, 503, 504].includes(response?.status)) {
        await response.body?.cancel();
        throw unavailable();
      }
      const result = validateBatch(await readJson(response, maximumResponseBytes), batch.length);
      signal?.throwIfAborted();
      dimension ??= result[0].length;
      if (result.some((vector) => vector.length !== dimension)) {
        throw new TypeError('Workspace embedding endpoint changed vector dimensions between batches.');
      }
      vectors.push(...result);
    }
    return vectors;
  };
}
