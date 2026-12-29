import { observeSpeechPitch } from './speech-pitch-observation.js';

const bounds = Object.freeze({ speed: [0.5, 2], pitch: [-0.15, 0.15], intonation: [0, 2], volume: [0, 2] });

// 話者一覧の文化名を表示用の言語タグに揃える。
export function speechSpeakerLanguage(speaker, backend) {
  if (backend === 'voicevox') return 'ja-JP';
  if (backend !== 'windows' || typeof speaker?.culture !== 'string' || speaker.culture.length > 32) return null;
  try {
    const locale = new Intl.Locale(speaker.culture);
    return locale.language && locale.language !== 'und' ? locale.baseName : null;
  } catch { return null; }
}

function validateSegments(segments, maxSegmentLength) {
  if (!Array.isArray(segments) || !segments.length || segments.length > 64) throw new TypeError('Invalid speech segments.');
  let length = 0;
  const validated = segments.map(segment => {
    if (!segment || Object.keys(segment).some(key => !['text', 'speaker', 'pauseMs', 'settings', 'morph', 'backend'].includes(key))
        || (segment.backend !== undefined && !['voicevox', 'windows'].includes(segment.backend))
        || typeof segment.text !== 'string' || !segment.text.trim() || segment.text.length > maxSegmentLength
        || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7f]/u.test(segment.text)
        || !Number.isSafeInteger(segment.speaker) || segment.speaker < 0 || segment.speaker > 2147483647) {
      throw new TypeError('Invalid speech segment.');
    }
    length += segment.text.length;
    if (length > 20000) throw new RangeError('Speech text exceeds limit.');
    const pauseMs = segment.pauseMs ?? 0, settings = segment.settings ?? {};
    if (!Number.isSafeInteger(pauseMs) || pauseMs < 0 || pauseMs > 5000 || !settings || typeof settings !== 'object'
        || Array.isArray(settings) || Object.entries(settings).some(([key, value]) => !Object.hasOwn(bounds, key)
          || !Number.isFinite(value) || value < bounds[key][0] || value > bounds[key][1])) {
      throw new RangeError('Invalid speech settings.');
    }
    const morph = segment.morph;
    if (morph !== undefined && (!morph || typeof morph !== 'object' || Array.isArray(morph)
        || Object.keys(morph).some(key => !['target', 'rate'].includes(key))
        || !Number.isSafeInteger(morph.target) || morph.target < 0 || morph.target > 2147483647
        || morph.target === segment.speaker || !Number.isFinite(morph.rate) || morph.rate < 0 || morph.rate > 1)) {
      throw new RangeError('Invalid speech morphing settings.');
    }
    if (segment.backend === 'windows' && (morph || (settings.pitch ?? 0) !== 0
        || (settings.intonation ?? 1) !== 1 || (settings.volume ?? 1) > 1)) throw new RangeError('Unsupported Windows speech settings.');
    return Object.freeze({ text: segment.text.trim(), speaker: segment.speaker, pauseMs, settings: Object.freeze({ ...settings }),
      ...(segment.backend === 'windows' ? { backend: 'windows' } : {}),
      ...(morph ? { morph: Object.freeze({ target: morph.target, rate: morph.rate }) } : {}) });
  });
  if (new Set(validated.map(segment => segment.backend ?? 'voicevox')).size !== 1) {
    throw new TypeError('Speech segments must use one backend.');
  }
  return Object.freeze(validated);
}

export function validateSpeechPlan(segments) {
  return validateSegments(segments, 2000);
}

// 話者と調整値を維持し、長文を文末優先で合成可能な長さに分割する。
export function splitSpeechPlan(segments) {
  const input = validateSegments(segments, 20000), result = [];
  for (const segment of input) {
    let remaining = segment.text;
    while (remaining.length > 2000) {
      let limit = 2000;
      if (/[\uD800-\uDBFF]/u.test(remaining[limit - 1])) limit--;
      const prefix = remaining.slice(0, limit);
      const boundaries = [...prefix.matchAll(/[。！？!?\n]/gu)];
      const last = boundaries.at(-1);
      const cut = last && last.index >= limit / 2 ? last.index + last[0].length : limit;
      const text = remaining.slice(0, cut).trim();
      if (text) result.push({ ...segment, text, pauseMs: 0 });
      remaining = remaining.slice(cut).trimStart();
    }
    if (remaining) result.push({ ...segment, text: remaining });
  }
  return validateSpeechPlan(result);
}

// PCM 16bit WAV のデータチャンクを検査してから連結する。
export function joinSpeechWaves(segments) {
  if (!Array.isArray(segments) || !segments.length) throw new TypeError('Speech waves are required.');
  const chunks = []; let format, total = 0;
  const ascii = (bytes, offset, count) => String.fromCharCode(...bytes.subarray(offset, offset + count));
  for (const { bytes, pauseMs } of segments) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 44 || ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 4) !== 'WAVE'
        || !Number.isSafeInteger(pauseMs) || pauseMs < 0 || pauseMs > 5000) throw new TypeError('Invalid speech WAV.');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(4, true) + 8 !== bytes.length) throw new TypeError('Invalid WAV length.');
    let current, data;
    for (let offset = 12; offset + 8 <= bytes.length;) {
      const name = ascii(bytes, offset, 4), size = view.getUint32(offset + 4, true), start = offset + 8;
      if (start + size > bytes.length) throw new TypeError('Invalid WAV chunk.');
      if (name === 'fmt ') {
        if (current || size < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 14, true) !== 16) {
          throw new TypeError('PCM 16-bit WAV is required.');
        }
        const channels = view.getUint16(start + 2, true), rate = view.getUint32(start + 4, true);
        if (![1, 2].includes(channels) || rate < 8000 || rate > 96000 || view.getUint16(start + 12, true) !== channels * 2) {
          throw new TypeError('Invalid WAV format.');
        }
        current = { channels, rate };
      } else if (name === 'data') {
        if (data) throw new TypeError('Duplicate WAV data.');
        data = bytes.subarray(start, start + size);
      }
      offset = start + size + (size % 2);
      if (offset > bytes.length || (offset < bytes.length && offset + 8 > bytes.length)) throw new TypeError('Invalid WAV padding.');
    }
    if (!current || !data?.length || data.length % (current.channels * 2)) throw new TypeError('Invalid WAV data.');
    if (format && (format.channels !== current.channels || format.rate !== current.rate)) throw new TypeError('WAV formats differ.');
    format = current;
    const silence = Math.round(current.rate * pauseMs / 1000) * current.channels * 2;
    total += data.length + silence;
    if (total > 128 * 1024 ** 2) throw new RangeError('Speech output exceeds limit.');
    chunks.push(data, new Uint8Array(silence));
  }
  const result = new Uint8Array(44 + total), view = new DataView(result.buffer);
  const put = (offset, text) => result.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, 36 + total, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, format.channels, true); view.setUint32(24, format.rate, true);
  view.setUint32(28, format.rate * format.channels * 2, true); view.setUint16(32, format.channels * 2, true);
  view.setUint16(34, 16, true); put(36, 'data'); view.setUint32(40, total, true);
  let offset = 44;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.length; }
  return result;
}

// 20 ms ごとの平均二乗値から内部の低信号区間を観測する。
// 冒頭と末尾の無音は内部の間に含めない。
function speechPauseObservation(view, length) {
  const channels = view.getUint16(22, true), rate = view.getUint32(24, true);
  const windowFrames = Math.max(1, Math.round(rate * 0.02));
  const frames = (length - 44) / (channels * 2);
  let heard = false, pending = 0, longest = 0;
  for (let first = 0; first < frames; first += windowFrames) {
    const count = Math.min(windowFrames, frames - first);
    let energy = 0;
    for (let frame = first; frame < first + count; frame++) {
      for (let channel = 0; channel < channels; channel++) {
        const sample = view.getInt16(44 + (frame * channels + channel) * 2, true);
        energy += sample * sample;
      }
    }
    if (energy / (count * channels) <= 184 ** 2) {
      if (heard) pending += count;
    } else {
      if (heard) longest = Math.max(longest, pending);
      heard = true;
      pending = 0;
    }
  }
  return Math.round(longest / rate * 1000) / 1000;
}

// 信号の有無と飽和を検査する。間の観測から発音や自然さは判定しない。
export function inspectSpeechSignal(bytes) {
  let wave;
  try { wave = joinSpeechWaves([{ bytes, pauseMs: 0 }]); }
  catch { return { outcome: 'failed', evidence: 'PCM WAVの形式または長さが不正です。' }; }
  const view = new DataView(wave.buffer);
  let peak = 0, clipped = 0;
  const samples = (wave.length - 44) / 2;
  for (let offset = 44; offset < wave.length; offset += 2) {
    const value = Math.abs(view.getInt16(offset, true));
    peak = Math.max(peak, value);
    if (value >= 32760) clipped++;
  }
  if (peak <= 184) return { outcome: 'failed', evidence: '音声に十分な信号がありません。' };
  const fraction = clipped / samples;
  const pause = speechPauseObservation(view, wave.length);
  const pitch = observeSpeechPitch(view);
  const pitchEvidence = pitch ? ` 周期性のある${pitch.count}区間の推定音高中央値は${pitch.medianHz} Hz、10〜90百分位の幅は${pitch.rangeSemitones}半音です。`
    : ' 音高は十分に推定できませんでした。';
  const timing = ' 内部の低信号区間の最長は約 ' + pause + ' 秒です。' + pitchEvidence + ' 自然さは未判定です。';
  if (fraction >= 0.001) return { outcome: 'improve', evidence: '飽和に近いサンプルが ' + (fraction * 100).toFixed(2) + '% あります。' + timing };
  return { outcome: 'pass', evidence: 'PCM WAVの形式、信号の存在、飽和率を確認しました。' + timing };
}

export function validateSpeechProcessing(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)
      || Object.keys(options).some(key => !['trimSilence', 'noiseGate', 'normalize'].includes(key))
      || Object.values(options).some(value => typeof value !== 'boolean')) throw new TypeError('Invalid speech processing options.');
  return Object.freeze({ ...options });
}

// 連結後の標準 PCM WAV に対し、明示指定された処理だけを行う。
export function processSpeechWave(bytes, options = {}) {
  options = validateSpeechProcessing(options);
  const canonical = joinSpeechWaves([{ bytes, pauseMs: 0 }]);
  if (!Object.values(options).some(Boolean)) return canonical;
  const view = new DataView(canonical.buffer), channels = view.getUint16(22, true), rate = view.getUint32(24, true);
  const frames = (canonical.length - 44) / (channels * 2), threshold = 184;
  const sample = (frame, channel) => view.getInt16(44 + (frame * channels + channel) * 2, true);
  let start = 0, end = frames;
  if (options.trimSilence) {
    const audible = frame => Array.from({ length: channels }, (_, channel) => Math.abs(sample(frame, channel))).some(value => value > threshold);
    while (start < end && !audible(start)) start++;
    while (end > start && !audible(end - 1)) end--;
    if (start === end) throw new TypeError('Speech contains no audible samples.');
    const padding = Math.round(rate * 0.01);
    start = Math.max(0, start - padding); end = Math.min(frames, end + padding);
  }
  let peak = 0;
  if (options.normalize) for (let frame = start; frame < end; frame++) {
    for (let channel = 0; channel < channels; channel++) peak = Math.max(peak, Math.abs(sample(frame, channel)));
  }
  const gain = options.normalize && peak ? Math.min(2, 27852 / peak) : 1;
  let gate = 1, envelope = 0;
  const output = new Uint8Array(44 + (end - start) * channels * 2); output.set(canonical.subarray(0, 44));
  const result = new DataView(output.buffer);
  result.setUint32(4, output.length - 8, true); result.setUint32(40, output.length - 44, true);
  for (let frame = start; frame < end; frame++) {
    let level = 0;
    for (let channel = 0; channel < channels; channel++) level = Math.max(level, Math.abs(sample(frame, channel)));
    envelope += (level - envelope) * (level > envelope ? 0.2 : 0.005);
    const target = options.noiseGate && envelope < threshold ? 0.1 : 1;
    gate += (target - gate) * (target > gate ? 0.1 : 0.01);
    for (let channel = 0; channel < channels; channel++) {
      const value = Math.max(-32768, Math.min(32767, Math.round(sample(frame, channel) * gain * gate)));
      result.setInt16(44 + ((frame - start) * channels + channel) * 2, value, true);
    }
  }
  return output;
}
// Unicode のコードポイント数を累積生成量として数える。
export const speechResourceUnits = segments => segments.reduce((sum, segment) => sum + [...segment.text].length, 0);

