import { transformAudioSpectrum as transform, audioSpectrumSize as size, audioSpectrumHop as hop,
  audioSpectrumWindow as window } from './audio-harmonic-percussive.js';

function pcm(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44 || bytes.length > 32 * 1024 ** 2) throw new TypeError('Invalid WAV.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
  if (tag(0, 4) !== 'RIFF' || tag(8, 4) !== 'WAVE' || view.getUint32(4, true) + 8 !== bytes.length) throw new TypeError('Invalid WAV.');
  let rate, data;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new TypeError('Invalid WAV chunk.');
    const name = tag(offset, 4), length = view.getUint32(offset + 4, true), start = offset + 8;
    if (start + length + length % 2 > bytes.length) throw new TypeError('Invalid WAV chunk.');
    if (name === 'fmt ') {
      if (rate !== undefined || length < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 2, true) !== 2
          || view.getUint16(start + 12, true) !== 4 || view.getUint16(start + 14, true) !== 16) throw new TypeError('Stereo PCM required.');
      rate = view.getUint32(start + 4, true);
      if (rate < 8000 || rate > 96000 || view.getUint32(start + 8, true) !== rate * 4) throw new TypeError('Invalid WAV rate.');
    } else if (name === 'data') {
      if (data) throw new TypeError('Duplicate WAV data.');
      data = { start, length };
    }
    offset = start + length + length % 2;
  }
  if (!rate || !data?.length || data.length % 4) throw new TypeError('Invalid WAV data.');
  return { view, rate, start: data.start, frames: data.length / 4 };
}

function spectrum(source, start, channel) {
  const real = new Float64Array(size), imaginary = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const frame = start + i;
    if (frame >= 0 && frame < source.frames) real[i] = source.view.getInt16(source.start + frame * 4 + channel * 2, true) * window[i];
  }
  transform(real, imaginary, false);
  return { real, imaginary };
}

// 参照音の平均スペクトルに基づくマスクで抽出し、残差との和を元の PCM に保つ。
export function* separateReferencePcm(mixtureBytes, referenceBytes, stem, competingBytes = null) {
  if (!['reference', 'residual'].includes(stem)) throw new TypeError('Invalid stem.');
  const mixture = pcm(mixtureBytes), reference = pcm(referenceBytes);
  if (mixture.rate !== reference.rate) throw new TypeError('WAV rates differ.');
  const competing = competingBytes === null ? null : pcm(competingBytes);
  if (competing && competing.rate !== mixture.rate) throw new TypeError('WAV rates differ.');
  const bins = size / 2 + 1;
  function* profile(source) {
    const power = new Float64Array(bins);
    for (let index = 0; index <= Math.ceil(source.frames / hop); index++) {
      const channels = [0, 1].map(ch => spectrum(source, (index - 1) * hop, ch));
      for (let k = 0; k < bins; k++) for (const { real, imaginary } of channels) power[k] += real[k] ** 2 + imaginary[k] ** 2;
      if (index % 32 === 31) yield;
    }
    const total = power.reduce((sum, value) => sum + value, 0);
    if (!total) throw new TypeError('Silent audio cannot be profiled.');
    return power.map(value => value / total);
  }
  const target = yield* profile(reference), original = yield* profile(mixture);
  const mask = target.map((value, k) => original[k] > 1e-15 ? Math.min(1, value / original[k]) : 0);
  let templates;
  if (competing) {
    const other = yield* profile(competing);
    const first = target.map(Math.sqrt), second = other.map(Math.sqrt);
    const correlation = first.reduce((sum, value, k) => sum + value * second[k], 0);
    const determinant = 1 - correlation * correlation;
    if (determinant < 0.001) throw new TypeError('Reference sounds are indistinguishable.');
    templates = { first, second, correlation, determinant };
  }
  const output = new Uint8Array(44 + mixture.frames * 4), out = new DataView(output.buffer);
  const put = (offset, text) => output.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); out.setUint32(4, output.length - 8, true); put(8, 'WAVEfmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, mixture.rate, true);
  out.setUint32(28, mixture.rate * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true);
  put(36, 'data'); out.setUint32(40, mixture.frames * 4, true);
  const sums = [new Float64Array(size), new Float64Array(size)], weights = new Float64Array(size);
  for (let index = 0; index <= Math.ceil(mixture.frames / hop); index++) {
    const start = (index - 1) * hop;
    const channels = [0, 1].map(ch => spectrum(mixture, start, ch));
    if (templates) {
      const { first, second, correlation, determinant } = templates;
      const magnitude = new Float64Array(bins);
      let dotFirst = 0, dotSecond = 0;
      for (let k = 0; k < bins; k++) {
        magnitude[k] = Math.hypot(channels[0].real[k], channels[0].imaginary[k], channels[1].real[k], channels[1].imaginary[k]);
        dotFirst += magnitude[k] * first[k]; dotSecond += magnitude[k] * second[k];
      }
      let a = (dotFirst - correlation * dotSecond) / determinant;
      let b = (dotSecond - correlation * dotFirst) / determinant;
      // 非負制約の境界上では、残差が小さい単一成分を選ぶ。
      if (a < 0 || b < 0) {
        if (dotFirst >= dotSecond) { a = dotFirst; b = 0; }
        else { a = 0; b = dotSecond; }
      }
      for (let k = 0; k < bins; k++) {
        const desired = a * first[k], competing = b * second[k];
        mask[k] = desired + competing > 1e-12 ? desired / (desired + competing) : 0;
      }
    }
    for (let ch = 0; ch < 2; ch++) {
      const { real, imaginary } = channels[ch];
      for (let k = 0; k < size; k++) { const gain = mask[Math.min(k, size - k)]; real[k] *= gain; imaginary[k] *= gain; }
      transform(real, imaginary, true);
      for (let i = 0; i < size; i++) {
        const frame = start + i;
        if (frame >= 0 && frame < mixture.frames) sums[ch][frame % size] += real[i] * window[i];
      }
    }
    for (let i = 0; i < size; i++) {
      const frame = start + i;
      if (frame >= 0 && frame < mixture.frames) weights[frame % size] += window[i] ** 2;
    }
    for (let frame = Math.max(0, start); frame < Math.min(mixture.frames, start + hop); frame++) {
      const slot = frame % size;
      for (let ch = 0; ch < 2; ch++) {
        const sample = mixture.view.getInt16(mixture.start + frame * 4 + ch * 2, true);
        const extracted = Math.max(-32768, sample - 32767, Math.min(32767, sample + 32768, Math.round(sums[ch][slot] / weights[slot])));
        out.setInt16(44 + frame * 4 + ch * 2, stem === 'reference' ? extracted : sample - extracted, true);
        sums[ch][slot] = 0;
      }
      weights[slot] = 0;
    }
    if (index % 32 === 31) yield;
  }
  return output;
}
