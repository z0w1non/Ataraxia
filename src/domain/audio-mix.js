// 同形式の PCM WAV 素材だけを、指定位置と音量で合成する。
export function mixPcmWaves(tracks, { normalize = false } = {}) {
  if (!Array.isArray(tracks) || !tracks.length || tracks.length > 32 || typeof normalize !== 'boolean') {
    throw new TypeError('Invalid audio mix.');
  }
  let format, frames = 0, work = 0;
  const sources = tracks.map(track => {
    if (!track || Object.keys(track).some(key => !['bytes', 'offsetMs', 'gain', 'loopMs'].includes(key))) throw new TypeError('Invalid audio track.');
    const { bytes, offsetMs = 0, gain = 1, loopMs = null } = track;
    if (!(bytes instanceof Uint8Array) || bytes.length < 44 || bytes.length > 128 * 1024 ** 2
        || !Number.isSafeInteger(offsetMs) || offsetMs < 0 || offsetMs > 600000
        || !Number.isFinite(gain) || gain < 0 || gain > 2
        || (loopMs !== null && (!Number.isSafeInteger(loopMs) || loopMs < 1 || loopMs > 600000))) throw new TypeError('Invalid audio track.');
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const name = (offset, length) => String.fromCharCode(...bytes.subarray(offset, offset + length));
    if (name(0, 4) !== 'RIFF' || name(8, 4) !== 'WAVE' || view.getUint32(4, true) + 8 !== bytes.length) throw new TypeError('Invalid WAV.');
    let current, data;
    for (let offset = 12; offset < bytes.length;) {
      if (offset + 8 > bytes.length) throw new TypeError('Invalid WAV chunk.');
      const tag = name(offset, 4), size = view.getUint32(offset + 4, true), start = offset + 8;
      if (start + size + size % 2 > bytes.length) throw new TypeError('Invalid WAV chunk.');
      if (tag === 'fmt ') {
        if (current || size < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 14, true) !== 16) throw new TypeError('PCM 16-bit WAV required.');
        const channels = view.getUint16(start + 2, true), rate = view.getUint32(start + 4, true);
        if (![1, 2].includes(channels) || rate < 8000 || rate > 96000 || view.getUint16(start + 12, true) !== channels * 2) throw new TypeError('Invalid WAV format.');
        current = { channels, rate };
      } else if (tag === 'data') {
        if (data) throw new TypeError('Duplicate WAV data.');
        data = { start, size };
      }
      offset = start + size + size % 2;
    }
    if (!current || !data?.size || data.size % (current.channels * 2)) throw new TypeError('Invalid WAV data.');
    if (format && (format.channels !== current.channels || format.rate !== current.rate)) throw new TypeError('WAV formats differ.');
    format = current;
    const count = data.size / (current.channels * 2), offset = Math.round(offsetMs * current.rate / 1000);
    const length = loopMs === null ? count : Math.round(loopMs * current.rate / 1000);
    work += length * current.channels;
    if (work > 64 * 1024 ** 2) throw new RangeError('Audio mix exceeds processing limit.');
    frames = Math.max(frames, offset + length);
    if (frames * current.channels * 2 > 128 * 1024 ** 2) throw new RangeError('Audio mix exceeds limit.');
    // 明示的な反復では末尾と先頭を最大5ms重ね、境界の波形不連続を抑える。
    const overlap = loopMs !== null && length > count ? Math.min(Math.round(current.rate * 0.005), Math.floor(count / 4)) : 0;
    return { view, start: data.start, count, offset, length, gain, overlap: overlap >= 2 ? overlap : 0 };
  });
  const { channels, rate } = format;
  const samples = new Float64Array(frames * channels);
  for (const source of sources) for (let frame = 0; frame < source.length; frame++) {
    const seam = source.count - source.overlap;
    const phase = source.overlap && frame >= seam ? (frame - seam) % seam : frame % source.count;
    const blend = source.overlap && frame >= seam && phase < source.overlap;
    for (let channel = 0; channel < channels; channel++) {
      let sample = source.view.getInt16(source.start + (phase * channels + channel) * 2, true);
      if (blend) {
        const weight = phase / (source.overlap - 1);
        const tail = source.view.getInt16(source.start + ((seam + phase) * channels + channel) * 2, true);
        sample = tail * (1 - weight) + sample * weight;
      }
      samples[(source.offset + frame) * channels + channel] += sample * source.gain;
    }
  }
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const scale = normalize && peak ? 32767 / peak : 1;
  const output = new Uint8Array(44 + samples.length * 2), view = new DataView(output.buffer);
  const put = (offset, text) => output.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, output.length - 8, true); put(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, channels, true); view.setUint32(24, rate, true);
  view.setUint32(28, rate * channels * 2, true); view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, Math.max(-32768, Math.min(32767, Math.round(sample * scale))), true));
  return output;
}
