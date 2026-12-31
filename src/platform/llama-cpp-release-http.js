import { selectLlamaCppRelease } from '../domain/llama-cpp-release.js';

export function createLlamaCppReleaseHttpPort({ fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Release fetch port required.');
  return async (build, { signal } = {}) => {
    if (!['cpu', 'vulkan'].includes(build)) throw new TypeError('Unsupported llama.cpp build.');
    const deadline = AbortSignal.timeout(15000);
    const response = await fetchImpl('https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=5', {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'Ataraxia' }, redirect: 'error',
      credentials: 'omit', cache: 'no-store', signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
    if (!response?.ok || !response.body?.getReader) {
      throw Object.assign(new Error('llama.cpp release lookup failed.'), {
        code: response && (response.status === 429 || response.status >= 500) ? 'ASSET_HTTP_UNAVAILABLE' : undefined,
      });
    }
    const reader = response.body.getReader(), chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 16 * 1024 ** 2) { await reader.cancel(); throw new RangeError('Release metadata exceeds size limit.'); }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock(); }
    return selectLlamaCppRelease(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))), build);
  };
}
