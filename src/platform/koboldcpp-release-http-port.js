const latestReleaseUrl = 'https://api.github.com/repos/LostRuins/koboldcpp/releases/latest';

async function readBounded(response, maximumBytes) {
  const length = response.headers.get('content-length');
  if (length !== null && /^\d+$/u.test(length) && Number(length) > maximumBytes) {
    await response.body?.cancel(); throw new RangeError('KoboldCpp release response exceeds its size limit.');
  }
  const reader = response.body?.getReader?.();
  if (!reader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maximumBytes) throw new RangeError('KoboldCpp release response exceeds its size limit.');
    return text;
  }
  const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maximumBytes) { await reader.cancel(); throw new RangeError('KoboldCpp release response exceeds its size limit.'); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)); }
  catch { throw new TypeError('KoboldCpp release response is not valid UTF-8.'); }
}

export function createKoboldCppReleaseHttpPort({ fetchImpl = globalThis.fetch, timeoutMs = 12_000,
  maxResponseBytes = 4_194_304 } = {}) {
  if (typeof fetchImpl !== 'function' || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60_000
      || !Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1 || maxResponseBytes > 4_194_304) {
    throw new TypeError('KoboldCpp release HTTP limits or fetch adapter are invalid.');
  }
  return async function getLatestRelease({ signal: callerSignal } = {}) {
    if (callerSignal !== undefined && typeof callerSignal.addEventListener !== 'function') throw new TypeError('KoboldCpp release abort signal is invalid.');
    const signal = callerSignal ? AbortSignal.any([callerSignal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
    const response = await fetchImpl(latestReleaseUrl, { method: 'GET',
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'Ataraxia' }, redirect: 'error',
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal });
    if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') throw new TypeError('GitHub returned an invalid response.');
    if (!response.ok) throw Object.assign(new Error(`GitHub release lookup returned HTTP ${response.status}.`), {
      code: response.status === 429 || response.status >= 500 ? 'ASSET_HTTP_UNAVAILABLE' : undefined,
    });
    if (!/^application\/json(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) throw new TypeError('GitHub release lookup did not return JSON.');
    let release;
    try { release = JSON.parse(await readBounded(response, maxResponseBytes)); }
    catch (error) { if (error instanceof RangeError) throw error; throw new TypeError('GitHub release manifest is malformed.'); }
    if (!release || typeof release !== 'object' || Array.isArray(release) || !Array.isArray(release.assets)) throw new TypeError('GitHub release manifest has an invalid shape.');
    return release;
  };
}
