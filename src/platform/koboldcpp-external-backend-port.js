const failure = code => Object.assign(new Error(code), { code });

// 接続先は信頼済みの設定から固定する。応答や呼出引数から URL を組み立てない。
function resolveOrigin(mode, endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 2048) throw new TypeError('Invalid backend endpoint.');
  let url;
  try { url = new URL(endpoint); } catch { throw new TypeError('Invalid backend endpoint.'); }
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new TypeError('Backend endpoint must be an origin without credentials.');
  }
  if (mode === 'external') {
    if (!/^http:\/\/127\.0\.0\.1(?::\d{1,5})?\/?$/u.test(endpoint) || url.protocol !== 'http:'
        || url.hostname !== '127.0.0.1') throw new TypeError('External backend must use IPv4 loopback.');
  } else if (mode === 'remote') {
    if (url.protocol !== 'https:' || !/^https:\/\//u.test(endpoint)) throw new TypeError('Remote backend must use HTTPS.');
  } else throw new TypeError('Invalid external backend mode.');
  return url.origin;
}

function untilAborted(operation, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    Promise.resolve().then(() => { signal.throwIfAborted(); return operation(); })
      .then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

async function readJson(response, limit, signal) {
  const length = response.headers?.get('content-length');
  if (length !== null && length !== undefined && /^\d+$/u.test(length) && Number(length) > limit) {
    void response.body?.cancel().catch(() => {});
    throw failure('BACKEND_PROBE_RESPONSE_TOO_LARGE');
  }
  if (typeof response.body?.getReader !== 'function') throw failure('BACKEND_PROBE_INVALID_RESPONSE');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const chunk = await untilAborted(() => reader.read(), signal);
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) throw failure('BACKEND_PROBE_RESPONSE_TOO_LARGE');
      chunks.push(chunk.value);
    }
  } finally {
    void reader.cancel().catch(() => {});
    try { reader.releaseLock(); } catch { /* 中断中の read が残る場合がある。 */ }
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw failure('BACKEND_PROBE_INVALID_RESPONSE'); }
}

// 起動・停止ポートを持たない。呼び出し許可は backend lifecycle が確認する。
export function createKoboldCppExternalBackendPort({ mode, endpoint, fetchImpl = globalThis.fetch,
  timeoutMs = 5000, maxResponseBytes = 65536 } = {}) {
  const origin = resolveOrigin(mode, endpoint);
  if (typeof fetchImpl !== 'function' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30000
      || !Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > 1048576) {
    throw new TypeError('Invalid backend probe ports or limits.');
  }
  const inspect = async (descriptor, { signal } = {}) => {
    signal?.throwIfAborted();
    if (descriptor?.mode !== mode) throw new TypeError('Backend mode differs from the configured endpoint.');
    return { condition: 'available', version: null, storageRef: null };
  };
  const probe = async (descriptor, { signal } = {}) => {
    await inspect(descriptor, { signal });
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(failure('BACKEND_PROBE_TIMEOUT')), timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal;
    try {
      for (const [path, valid] of [
        ['/api/extra/version', body => typeof body?.version === 'string' && Boolean(body.version.trim())],
        ['/api/v1/model', body => body !== null && typeof body === 'object' && !Array.isArray(body)
          && typeof body.result === 'string' && Boolean(body.result.trim()) && body.result.trim() !== 'koboldcpp/protected-model'],
      ]) {
        const response = await untilAborted(() => fetchImpl(origin + path, {
          method: 'GET', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: combined,
          headers: { accept: 'application/json' },
        }), combined);
        if (!response?.ok) {
          void response?.body?.cancel().catch(() => {});
          return false;
        }
        if (!valid(await readJson(response, maxResponseBytes, combined))) return false;
      }
      combined.throwIfAborted();
      return true;
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      if (timeout.signal.aborted) throw failure('BACKEND_PROBE_TIMEOUT');
      if (['BACKEND_PROBE_RESPONSE_TOO_LARGE', 'BACKEND_PROBE_INVALID_RESPONSE'].includes(error?.code)) throw failure(error.code);
      throw failure('BACKEND_PROBE_FAILED');
    } finally { clearTimeout(timer); }
  };
  return Object.freeze({ inspect, probe });
}
