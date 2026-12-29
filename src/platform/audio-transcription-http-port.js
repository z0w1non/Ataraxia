import { validateWorkspaceMedia } from '../domain/media-attachments.js';

const languages = /^(?:auto|[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)$/u;

function endpoint(config) {
  let base;
  try { base = new URL(config?.api_server); } catch { throw new TypeError('A valid local transcription server is required.'); }
  const host = base.hostname.toLowerCase().replace(/^\[|\]$/gu, '');
  const loopback = host === 'localhost' || host.endsWith('.localhost') || host === '::1'
    || (host.split('.').length === 4 && host.split('.').every((part) => /^\d{1,3}$/u.test(part)
      && Number(part) <= 255) && Number(host.split('.')[0]) === 127);
  if (!loopback || base.protocol !== 'http:' || base.username || base.password || base.search || base.hash) {
    throw new TypeError('Audio transcription is restricted to an HTTP loopback endpoint.');
  }
  return new URL('/v1/audio/transcriptions', base);
}

async function boundedText(response, maximum) {
  const length = response.headers.get('content-length');
  if (length !== null && Number(length) > maximum) { await response.body?.cancel(); throw new RangeError('Transcription response is too large.'); }
  if (!response.body?.getReader) {
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maximum) throw new RangeError('Transcription response is too large.');
    return text;
  }
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength;
      if (size > maximum) { await reader.cancel(); throw new RangeError('Transcription response is too large.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function createAudioTranscriptionHttpPort({ fetchImpl = globalThis.fetch, timeoutMs = 120_000, maxResponseBytes = 1_048_576 } = {}) {
  if (typeof fetchImpl !== 'function') throw new TypeError('Transcription port requires fetch.');
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120_000) throw new RangeError('Transcription timeout must be between 1 and 120 seconds.');
  if (!Number.isSafeInteger(maxResponseBytes) || maxResponseBytes < 1) throw new RangeError('Response size limit must be positive.');
  return async function transcribe(config, media, { language = 'auto', signal, timestamps = false } = {}) {
    const url = endpoint(config); const audio = validateWorkspaceMedia(media, 'audio');
    if (typeof language !== 'string' || !languages.test(language) || typeof timestamps !== 'boolean') throw new TypeError('Transcription options are invalid.');
    if (signal !== undefined && (!signal || typeof signal.aborted !== 'boolean')) throw new TypeError('Cancellation signal is invalid.');
    signal?.throwIfAborted?.();
    const timeout = AbortSignal.timeout(timeoutMs);
    const requestSignal = signal ? AbortSignal.any([timeout, signal]) : timeout;
    const form = new FormData();
    form.append('file', new Blob([Buffer.from(audio.data_base64, 'base64')], { type: audio.mime_type }), audio.path.split('/').at(-1));
    form.append('language', language);
    form.append('suppress_non_speech', 'true');
    const send = () => fetchImpl(url, { method: 'POST', headers: { accept: 'application/json' }, body: form,
      redirect: 'error', signal: requestSignal });
    // KoboldCpp の時刻出力はネイティブ API の return_timestamps を使用する。
    let response = timestamps ? await fetchImpl(new URL('/api/extra/transcribe', url), {
      method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ audio_data: audio.data_base64, language, suppress_non_speech: true, return_timestamps: true }),
      redirect: 'error', signal: requestSignal
    }) : await send();
    // 時刻出力に非対応のモデルでは、内容形式へ一度だけ戻す。
    if (timestamps && [400, 422].includes(response?.status)) {
      await response.body?.cancel?.();
      response = await send();
    }
    if (!response || typeof response.status !== 'number' || typeof response.headers?.get !== 'function') throw new TypeError('Transcription transport returned an invalid response.');
    if (!response.ok) throw new Error(`Transcription service returned HTTP ${response.status}.`);
    if (!/^application\/(?:[a-z0-9.+-]+\+)?json(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
      throw new TypeError('Transcription service returned a non-JSON response.');
    }
    let parsed;
    try { parsed = JSON.parse(await boundedText(response, maxResponseBytes)); }
    catch (error) { if (error instanceof RangeError) throw error; throw new TypeError('Transcription service returned invalid JSON.'); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new TypeError('Transcription response must be an object.');
    if (timestamps && Array.isArray(parsed.words) && !Array.isArray(parsed.segments) && parsed.words.length <= 1000) {
      const segments = parsed.words.map(item => ({ start: item?.start, end: item?.end, text: item?.text ?? item?.word }));
      return { ...parsed, segments };
    }
    return parsed;
  };
}
