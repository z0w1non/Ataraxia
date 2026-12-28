import { validateSpeechPlan } from '../domain/speech-plan.js';

async function boundedBytes(response, limit) {
  if (!response?.ok || typeof response.body?.getReader !== 'function') throw new Error('VOICEVOX response is unavailable.');
  const length = response.headers.get('content-length');
  if (length !== null && Number(length) > limit) { await response.body.cancel(); throw new RangeError('VOICEVOX response exceeds limit.'); }
  const reader = response.body.getReader(), chunks = []; let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > limit) { await reader.cancel(); throw new RangeError('VOICEVOX response exceeds limit.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return bytes;
}

function loopbackOrigin(origin, fetchImpl) {
  const base = new URL(origin);
  if (base.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(base.hostname) || base.username || base.password
      || base.pathname !== '/' || base.search || base.hash || typeof fetchImpl !== 'function') {
    throw new TypeError('VOICEVOX requires an HTTP loopback origin.');
  }
  return base;
}

export function createVoicevoxSpeakerListPort({ origin = 'http://127.0.0.1:50021', fetchImpl = globalThis.fetch } = {}) {
  const base = loopbackOrigin(origin, fetchImpl);
  return async function listSpeakers({ signal } = {}) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(15000), requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetchImpl(new URL('/speakers', base), { method: 'GET', redirect: 'error', signal: requestSignal });
    if (!/^application\/json(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel(); throw new TypeError('VOICEVOX speakers must be JSON.');
    }
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBytes(response, 1024 ** 2)));
    if (!Array.isArray(data) || data.length > 1000) throw new TypeError('Invalid VOICEVOX speakers.');
    const styles = [];
    for (const speaker of data) {
      if (typeof speaker?.name !== 'string' || !speaker.name.trim() || speaker.name.length > 160 || !Array.isArray(speaker.styles)
          || speaker.styles.length > 100) throw new TypeError('Invalid VOICEVOX speaker.');
      for (const style of speaker.styles) {
        if (typeof style?.name !== 'string' || !style.name.trim() || style.name.length > 160
            || !Number.isSafeInteger(style.id) || style.id < 0 || style.id > 2147483647) throw new TypeError('Invalid VOICEVOX style.');
        if (style.type !== undefined && !['talk', 'streaming_talk'].includes(style.type)) continue;
        styles.push({ id: style.id, name: `${speaker.name} / ${style.name}` });
      }
    }
    if (styles.length > 10000 || new Set(styles.map(style => style.id)).size !== styles.length) throw new TypeError('Invalid VOICEVOX styles.');
    return styles;
  };
}

export function createVoicevoxMorphableTargetsPort({ origin = 'http://127.0.0.1:50021', fetchImpl = globalThis.fetch } = {}) {
  const base = loopbackOrigin(origin, fetchImpl);
  return async function targets(speaker, { signal } = {}) {
    if (!Number.isSafeInteger(speaker) || speaker < 0 || speaker > 2147483647) throw new TypeError('Invalid voice style.');
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(15000), requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetchImpl(new URL('/morphable_targets', base), { method: 'POST', redirect: 'error',
      signal: requestSignal, headers: { 'content-type': 'application/json' }, body: JSON.stringify([speaker]) });
    if (!/^application\/json(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel(); throw new TypeError('VOICEVOX morphing targets must be JSON.');
    }
    const result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBytes(response, 1024 ** 2)));
    if (!Array.isArray(result) || result.length !== 1 || !result[0] || typeof result[0] !== 'object') {
      throw new TypeError('Invalid VOICEVOX morphing targets.');
    }
    return Object.keys(result[0]).filter(key => /^\d+$/u.test(key) && result[0][key]?.is_morphable === true)
      .map(Number).filter(id => Number.isSafeInteger(id) && id <= 2147483647);
  };
}

export function createVoicevoxHttpPort({ origin = 'http://127.0.0.1:50021', fetchImpl = globalThis.fetch } = {}) {
  const base = loopbackOrigin(origin, fetchImpl);
  const targets = createVoicevoxMorphableTargetsPort({ origin, fetchImpl });
  return async function synthesize(segment, { signal } = {}) {
    const request = validateSpeechPlan([segment])[0];
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(120000), requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    if (request.morph) {
      if (!(await targets(request.speaker, { signal: requestSignal })).includes(request.morph.target)) {
        throw new Error('VOICEVOX does not permit this voice morphing pair.');
      }
    }
    const queryUrl = new URL('/audio_query', base);
    queryUrl.searchParams.set('text', request.text); queryUrl.searchParams.set('speaker', String(request.speaker));
    const queryResponse = await fetchImpl(queryUrl, { method: 'POST', redirect: 'error', signal: requestSignal });
    if (!/^application\/json(?:\s*;|\s*$)/iu.test(queryResponse.headers.get('content-type') ?? '')) {
      await queryResponse.body?.cancel(); throw new TypeError('VOICEVOX query must be JSON.');
    }
    const query = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBytes(queryResponse, 4 * 1024 ** 2)));
    if (!query || typeof query !== 'object' || Array.isArray(query)
        || !Array.isArray(query.accent_phrases ?? query.accentPhrases)) {
      throw new TypeError('VOICEVOX query is invalid.');
    }
    for (const [key, value] of Object.entries(request.settings)) {
      query[{ speed: 'speedScale', pitch: 'pitchScale', intonation: 'intonationScale', volume: 'volumeScale' }[key]] = value;
    }
    const synthUrl = new URL(request.morph ? '/synthesis_morphing' : '/synthesis', base);
    if (request.morph) {
      synthUrl.searchParams.set('base_speaker', String(request.speaker));
      synthUrl.searchParams.set('target_speaker', String(request.morph.target));
      synthUrl.searchParams.set('morph_rate', String(request.morph.rate));
    } else synthUrl.searchParams.set('speaker', String(request.speaker));
    const response = await fetchImpl(synthUrl, { method: 'POST', redirect: 'error', signal: requestSignal,
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(query) });
    if (!/^audio\/wav(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel(); throw new TypeError('VOICEVOX synthesis must return WAV.');
    }
    return boundedBytes(response, 32 * 1024 ** 2);
  };
}

export function createVoicevoxSingingPort({ origin = 'http://127.0.0.1:50021', fetchImpl = globalThis.fetch } = {}) {
  const base = loopbackOrigin(origin, fetchImpl);
  return async function sing({ notes, singer, decoder }, { signal } = {}) {
    if (!Array.isArray(notes) || !notes.length || notes.length > 256
        || ![singer, decoder].every(id => Number.isSafeInteger(id) && id >= 0 && id <= 2147483647)
        || notes.some(n => !n || !Number.isSafeInteger(n.frame_length) || n.frame_length < 1 || n.frame_length > 4096
          || !(n.key === null ? n.lyric === '' : Number.isSafeInteger(n.key) && n.key >= 36 && n.key <= 84
            && typeof n.lyric === 'string' && /^[ぁ-ゖァ-ヺー]{1,3}$/u.test(n.lyric)))
        || notes.reduce((sum, n) => sum + n.frame_length, 0) > 5600) throw new TypeError('Invalid singing score.');
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(180000), requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const queryUrl = new URL('/sing_frame_audio_query', base); queryUrl.searchParams.set('speaker', String(singer));
    const queryResponse = await fetchImpl(queryUrl, { method: 'POST', redirect: 'error', signal: requestSignal,
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ notes }) });
    if (!/^application\/json(?:\s*;|\s*$)/iu.test(queryResponse.headers.get('content-type') ?? '')) {
      await queryResponse.body?.cancel(); throw new TypeError('VOICEVOX singing query must be JSON.');
    }
    const query = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBytes(queryResponse, 8 * 1024 ** 2)));
    if (!Array.isArray(query?.f0) || !Array.isArray(query.volume) || !Array.isArray(query.phonemes)
        || query.f0.length > 6000 || query.volume.length !== query.f0.length) throw new TypeError('Invalid singing query.');
    query.outputSamplingRate = 24000; query.outputStereo = false;
    const synthUrl = new URL('/frame_synthesis', base); synthUrl.searchParams.set('speaker', String(decoder));
    const response = await fetchImpl(synthUrl, { method: 'POST', redirect: 'error', signal: requestSignal,
      headers: { 'content-type': 'application/json' }, body: JSON.stringify(query) });
    if (!/^audio\/wav(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel(); throw new TypeError('VOICEVOX singing must return WAV.');
    }
    return boundedBytes(response, 32 * 1024 ** 2);
  };
}
export function createVoicevoxSingingStylesPort({ origin = 'http://127.0.0.1:50021', fetchImpl = globalThis.fetch } = {}) {
  const base = loopbackOrigin(origin, fetchImpl);
  return async function list({ signal } = {}) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(15000), requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const response = await fetchImpl(new URL('/singers', base), { method: 'GET', redirect: 'error', signal: requestSignal });
    if (!/^application\/json(?:\s*;|\s*$)/iu.test(response.headers.get('content-type') ?? '')) {
      await response.body?.cancel(); throw new TypeError('VOICEVOX singers must be JSON.');
    }
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await boundedBytes(response, 1024 ** 2)));
    if (!Array.isArray(data) || data.length > 1000) throw new TypeError('Invalid singers.');
    const styles = [];
    for (const person of data) {
      if (typeof person?.name !== 'string' || person.name.length > 160 || !Array.isArray(person.styles) || person.styles.length > 100) throw new TypeError('Invalid singer.');
      for (const style of person.styles) {
        if (!['sing', 'singing_teacher', 'frame_decode'].includes(style?.type)) continue;
        if (!Number.isSafeInteger(style.id) || style.id < 0 || style.id > 2147483647
            || typeof style.name !== 'string' || style.name.length > 160) throw new TypeError('Invalid singing style.');
        styles.push({ id: style.id, type: style.type, name: person.name + ' / ' + style.name });
      }
    }
    if (styles.length > 10000 || new Set(styles.map(s => s.id)).size !== styles.length) throw new TypeError('Invalid singing styles.');
    return styles;
  };
}
