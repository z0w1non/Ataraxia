import { separateHarmonicPercussive } from './audio-harmonic-percussive.js';

export const AUDIO_STEMS = Object.freeze(['center', 'side', 'harmonic', 'percussive']);

// ステレオ PCM の成分を分離する。長い処理では途中で制御を返す。
export function* separateStereoPcmSteps(bytes, stem) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44 || bytes.length > 32 * 1024 ** 2
      || !AUDIO_STEMS.includes(stem)) throw new TypeError('Invalid stereo separation input.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (tag(0, 4) !== 'RIFF' || tag(8, 4) !== 'WAVE' || view.getUint32(4, true) + 8 !== bytes.length) throw new TypeError('Invalid WAV.');
  let rate, data;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new TypeError('Invalid WAV chunk.');
    const name = tag(offset, 4), size = view.getUint32(offset + 4, true), start = offset + 8;
    if (start + size + size % 2 > bytes.length) throw new TypeError('Invalid WAV chunk.');
    if (name === 'fmt ') {
      if (rate !== undefined || size < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 2, true) !== 2
          || view.getUint16(start + 12, true) !== 4 || view.getUint16(start + 14, true) !== 16) throw new TypeError('Stereo PCM 16-bit WAV required.');
      rate = view.getUint32(start + 4, true);
      if (rate < 8000 || rate > 96000 || view.getUint32(start + 8, true) !== rate * 4) throw new TypeError('Invalid WAV rate.');
    } else if (name === 'data') {
      if (data) throw new TypeError('Duplicate WAV data.');
      data = { start, size };
    }
    offset = start + size + size % 2;
  }
  if (!rate || !data?.size || data.size % 4) throw new TypeError('Invalid WAV data.');
  const output = new Uint8Array(44 + data.size), out = new DataView(output.buffer);
  const put = (offset, text) => output.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); out.setUint32(4, output.length - 8, true); put(8, 'WAVEfmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, rate, true);
  out.setUint32(28, rate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true);
  put(36, 'data'); out.setUint32(40, data.size, true);
  if (stem === 'harmonic' || stem === 'percussive') {
    yield* separateHarmonicPercussive(view, data.start, data.size / 4, output, stem);
    return output;
  }
  for (let i = 0; i < data.size; i += 4) {
    const left = view.getInt16(data.start + i, true), right = view.getInt16(data.start + i + 2, true);
    const center = Math.trunc((left + right) / 2);
    out.setInt16(44 + i, stem === 'center' ? center : left - center, true);
    out.setInt16(46 + i, stem === 'center' ? center : right - center, true);
  }
  return output;
}

export function separateStereoPcm(bytes, stem) {
  const steps = separateStereoPcmSteps(bytes, stem);
  let result;
  do { result = steps.next(); } while (!result.done);
  return result.value;
}
