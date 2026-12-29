// PCM の形式とデータ領域を共通に検査する。
function readPcmWave(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44 || bytes.length > 128 * 1024 ** 2) throw new TypeError('Invalid waveform input.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset, size) => String.fromCharCode(...bytes.subarray(offset, offset + size));
  if (tag(0, 4) !== 'RIFF' || tag(8, 4) !== 'WAVE' || view.getUint32(4, true) + 8 !== bytes.length) {
    throw new TypeError('Invalid WAV.');
  }
  let channels, rate, data;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new TypeError('Invalid WAV chunk.');
    const name = tag(offset, 4), size = view.getUint32(offset + 4, true), start = offset + 8;
    if (start + size + size % 2 > bytes.length) throw new TypeError('Invalid WAV chunk.');
    if (name === 'fmt ') {
      if (channels || size < 16 || view.getUint16(start, true) !== 1 || view.getUint16(start + 14, true) !== 16) {
        throw new TypeError('PCM 16-bit WAV required.');
      }
      channels = view.getUint16(start + 2, true);
      rate = view.getUint32(start + 4, true);
      if (![1, 2].includes(channels) || rate < 8000 || rate > 96000 || view.getUint16(start + 12, true) !== channels * 2
          || view.getUint32(start + 8, true) !== rate * channels * 2) throw new TypeError('Invalid WAV channels.');
    } else if (name === 'data') {
      if (data) throw new TypeError('Duplicate WAV data.');
      data = { start, size };
    }
    offset = start + size + size % 2;
  }
  if (!channels || !data?.size || data.size % (channels * 2)) throw new TypeError('Invalid WAV data.');
  return { view, channels, rate, data, frames: data.size / (channels * 2) };
}

// PCM の各区間のピークを一覧表示用に要約する。
export function summarizeAudioWaveform(bytes, bins = 96) {
  if (!Number.isSafeInteger(bins) || bins < 8 || bins > 256) throw new TypeError('Invalid waveform input.');
  const { view, channels, data, frames } = readPcmWave(bytes), peaks = Array(bins).fill(0);
  for (let frame = 0; frame < frames; frame++) {
    const bin = Math.min(bins - 1, Math.floor(frame * bins / frames));
    for (let channel = 0; channel < channels; channel++) {
      const sample = view.getInt16(data.start + (frame * channels + channel) * 2, true);
      peaks[bin] = Math.max(peaks[bin], Math.abs(sample) / 32768);
    }
  }
  return peaks;
}

// 尺・ピーク・クリッピングと、反復時の末尾から先頭への段差を観測する。
export function inspectAudioOutput(bytes, { loop = false } = {}) {
  if (typeof loop !== 'boolean') throw new TypeError('Invalid loop choice.');
  const { view, channels, rate, data, frames } = readPcmWave(bytes);
  let peak = 0, energy = 0, clippedSamples = 0, seamStep = 0;
  for (let frame = 0; frame < frames; frame++) for (let channel = 0; channel < channels; channel++) {
    const sample = view.getInt16(data.start + (frame * channels + channel) * 2, true);
    peak = Math.max(peak, Math.abs(sample)); energy += sample * sample;
    if (sample === -32768 || sample === 32767) clippedSamples++;
    if (loop && frame === frames - 1) {
      const first = view.getInt16(data.start + channel * 2, true);
      seamStep = Math.max(seamStep, Math.abs(sample - first));
    }
  }
  return { format: 'PCM16', rate, channels, durationMs: Math.round(frames * 1000 / rate), peak: peak / 32768,
    rms: Math.sqrt(energy / (frames * channels)) / 32768, clippedSamples, seamStep: loop ? seamStep / 32768 : null };
}
