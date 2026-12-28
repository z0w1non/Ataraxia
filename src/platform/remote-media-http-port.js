// 明示設定した接続先だけに、固定された JSON API 契約で接続する。
export function createRemoteMediaHttpPort({ allowedOrigins, getToken = async () => null, fetchImpl = globalThis.fetch } = {}) {
  if (!Array.isArray(allowedOrigins) || !allowedOrigins.length || ![getToken, fetchImpl].every(fn => typeof fn === 'function')) {
    throw new TypeError('Remote media transport ports are required.');
  }
  const allowed = new Set(allowedOrigins.map(value => {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash
        || !url.hostname.includes('.') || /^(?:localhost|\d+\.|\[)/iu.test(url.hostname)) throw new TypeError('Invalid remote origin.');
    return url.origin;
  }));
  async function request(origin, id, action, body, signal) {
    if (!allowed.has(origin) || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id)) {
      throw new Error('Remote media endpoint is not authorized.');
    }
    signal?.throwIfAborted();
    const token = await getToken(origin);
    if (token != null && (typeof token !== 'string' || !/^[A-Za-z0-9._~-]{1,4096}$/u.test(token))) throw new TypeError('Invalid remote credential.');
    const response = await fetchImpl(origin + '/v1/media/jobs' + (action === 'submit' ? '' : '/' + id)
      + (action === 'cancel' ? '/cancel' : action === 'download' ? '/artifact' : ''), {
      method: ['lookup', 'download'].includes(action) ? 'GET' : 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store',
      headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json', 'idempotency-key': id } : {}),
        ...(token ? { authorization: 'Bearer ' + token } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000)
    });
    if (action === 'lookup' && response.status === 404) { await response.body?.cancel(); return null; }
    if (!response.ok) { await response.body?.cancel(); throw new Error('Remote media request failed.'); }
    const reader = response.body?.getReader();
    if (!reader) throw new Error('Empty remote media response.');
    const chunks = []; let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length; if (size > (action === 'download' ? 64 : 1) * 1024 ** 2) throw new RangeError('Remote media response exceeds limit.');
        chunks.push(Buffer.from(value));
      }
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
    const bytes = Buffer.concat(chunks);
    return action === 'download' ? bytes : JSON.parse(bytes.toString('utf8'));
  }
  return Object.freeze({
    submit: ({ origin, id, ...body }, { signal } = {}) => request(origin, id, 'submit', { id, ...body }, signal),
    lookup: ({ origin, id }, { signal } = {}) => request(origin, id, 'lookup', null, signal),
    cancel: ({ origin, id }, { signal } = {}) => request(origin, id, 'cancel', {}, signal),
    download: ({ origin, id }, { signal } = {}) => request(origin, id, 'download', null, signal)
  });
}
