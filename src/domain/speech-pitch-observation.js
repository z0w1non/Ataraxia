// 標準 PCM WAV を等間隔に観測し、周期性が十分な区間だけ基本周波数を推定する。
// 発音や自然さの判定には使用しない。
export function observeSpeechPitch(view) {
  const channels = view.getUint16(22, true), rate = view.getUint32(24, true);
  const frames = (view.byteLength - 44) / (channels * 2);
  const stride = Math.max(1, Math.floor(rate / 8000)), sampleRate = rate / stride;
  const size = Math.round(sampleRate * 0.04), frameSize = size * stride;
  if (frames < frameSize || size < 100) return null;
  const count = Math.min(120, Math.floor(frames / frameSize)), pitches = [];
  const samples = new Float64Array(size);
  const minLag = Math.ceil(sampleRate / 400), maxLag = Math.floor(sampleRate / 60);
  for (let index = 0; index < count; index++) {
    const first = count === 1 ? 0 : Math.floor(index * (frames - frameSize) / (count - 1));
    let mean = 0;
    for (let i = 0; i < size; i++) {
      let value = 0;
      for (let j = 0; j < stride; j++) for (let ch = 0; ch < channels; ch++) {
        value += view.getInt16(44 + ((first + i * stride + j) * channels + ch) * 2, true);
      }
      samples[i] = value / (stride * channels); mean += samples[i];
    }
    mean /= size;
    let energy = 0;
    for (let i = 0; i < size; i++) { samples[i] -= mean; energy += samples[i] ** 2; }
    if (energy / size < 184 ** 2) continue;
    const correlations = [];
    for (let lag = minLag; lag <= maxLag; lag++) {
      let cross = 0, left = 0, right = 0;
      for (let i = 0; i < size - maxLag; i++) {
        const a = samples[i], b = samples[i + lag]; cross += a * b; left += a * a; right += b * b;
      }
      correlations.push(left && right ? cross / Math.sqrt(left * right) : 0);
    }
    const peak = Math.max(...correlations);
    if (peak < 0.8) continue;
    const pos = correlations.findIndex((value, i) => value >= peak * 0.95
      && (i === 0 || value >= correlations[i - 1]) && (i === correlations.length - 1 || value >= correlations[i + 1]));
    if (pos >= 0) pitches.push(sampleRate / (minLag + pos));
  }
  if (pitches.length < 5) return null;
  pitches.sort((a, b) => a - b);
  const percentile = p => pitches[Math.round((pitches.length - 1) * p)];
  return { count: pitches.length, medianHz: Math.round(percentile(0.5)),
    rangeSemitones: Math.round(12 * Math.log2(percentile(0.9) / percentile(0.1)) * 10) / 10 };
}
