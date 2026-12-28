// 時間方向と周波数方向の中央値から相補的なマスクを作り、重ね合わせて復元する。
const SIZE = 1024, HOP = SIZE / 2, BINS = SIZE / 2 + 1;
const window = Float64Array.from({ length: SIZE }, (_, i) => Math.sin(Math.PI * (i + 0.5) / SIZE));
const cosine = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.cos(2 * Math.PI * i / SIZE));
const sine = Float64Array.from({ length: SIZE / 2 }, (_, i) => Math.sin(2 * Math.PI * i / SIZE));
const reverse = Uint16Array.from({ length: SIZE }, (_, i) => {
  let result = 0;
  for (let bit = 0; bit < 10; bit++) { result = (result << 1) | (i & 1); i >>= 1; }
  return result;
});

function transform(real, imaginary, inverse) {
  for (let i = 0; i < SIZE; i++) {
    const j = reverse[i];
    if (j > i) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }
  for (let width = 2; width <= SIZE; width *= 2) {
    const half = width / 2, stride = SIZE / width;
    for (let start = 0; start < SIZE; start += width) {
      for (let j = 0; j < half; j++) {
        const a = start + j, b = a + half, k = j * stride;
        const c = cosine[k], s = inverse ? sine[k] : -sine[k];
        const r = real[b] * c - imaginary[b] * s, im = real[b] * s + imaginary[b] * c;
        real[b] = real[a] - r; imaginary[b] = imaginary[a] - im;
        real[a] += r; imaginary[a] += im;
      }
    }
  }
  if (inverse) for (let i = 0; i < SIZE; i++) { real[i] /= SIZE; imaginary[i] /= SIZE; }
}

export { transform as transformAudioSpectrum, SIZE as audioSpectrumSize, HOP as audioSpectrumHop,
  window as audioSpectrumWindow };

function medianFive(a, b, c, d, e) {
  if (a > b) [a, b] = [b, a];
  if (d > e) [d, e] = [e, d];
  if (a > c) [a, c] = [c, a];
  if (b > c) [b, c] = [c, b];
  if (a > d) [a, d] = [d, a];
  if (c > d) [c, d] = [d, c];
  if (b > e) [b, e] = [e, b];
  if (b > c) [b, c] = [c, b];
  if (d > e) [d, e] = [e, d];
  if (c > d) [c, d] = [d, c];
  return c;
}

// 入力と出力の PCM は呼び出し側で検証する。定期的に制御を返して取消を受け付ける。
export function* separateHarmonicPercussive(input, dataStart, frameCount, output, stem) {
  const last = Math.ceil(frameCount / HOP);
  const frames = new Map();
  const sum = [new Float64Array(SIZE), new Float64Array(SIZE)], weight = new Float64Array(SIZE);
  function frame(index) {
    if (frames.has(index)) return frames.get(index);
    const start = (index - 1) * HOP;
    const channels = Array.from({ length: 2 }, () => ({ real: new Float64Array(SIZE), imaginary: new Float64Array(SIZE) }));
    for (let ch = 0; ch < 2; ch++) {
      const { real, imaginary } = channels[ch];
      for (let i = 0; i < SIZE; i++) {
        const position = start + i;
        if (position >= 0 && position < frameCount) real[i] = input.getInt16(dataStart + position * 4 + ch * 2, true) * window[i];
      }
      transform(real, imaginary, false);
    }
    const magnitude = new Float64Array(BINS);
    for (let k = 0; k < BINS; k++) {
      magnitude[k] = Math.hypot(channels[0].real[k], channels[0].imaginary[k], channels[1].real[k], channels[1].imaginary[k]);
    }
    const result = { channels, magnitude }; frames.set(index, result); return result;
  }
  const out = new DataView(output.buffer, output.byteOffset, output.byteLength);
  for (let index = 0; index <= last; index++) {
    const current = frame(index), around = [-2, -1, 0, 1, 2].map(delta => frame(Math.max(0, Math.min(last, index + delta))).magnitude);
    for (let k = 0; k < BINS; k++) {
      const harmonic = medianFive(around[0][k], around[1][k], around[2][k], around[3][k], around[4][k]);
      const m = current.magnitude;
      const percussive = medianFive(m[Math.max(0, k - 2)], m[Math.max(0, k - 1)], m[k], m[Math.min(BINS - 1, k + 1)], m[Math.min(BINS - 1, k + 2)]);
      const denominator = harmonic * harmonic + percussive * percussive;
      const mask = denominator ? harmonic * harmonic / denominator : 0.5;
      for (const channel of current.channels) {
        channel.real[k] *= mask; channel.imaginary[k] *= mask;
        if (k > 0 && k < SIZE / 2) { channel.real[SIZE - k] *= mask; channel.imaginary[SIZE - k] *= mask; }
      }
    }
    const start = (index - 1) * HOP;
    for (let ch = 0; ch < 2; ch++) transform(current.channels[ch].real, current.channels[ch].imaginary, true);
    for (let i = 0; i < SIZE; i++) {
      const position = start + i;
      if (position < 0 || position >= frameCount) continue;
      const slot = position % SIZE;
      weight[slot] += window[i] * window[i];
      for (let ch = 0; ch < 2; ch++) sum[ch][slot] += current.channels[ch].real[i] * window[i];
    }
    for (let position = Math.max(0, start); position < Math.min(frameCount, start + HOP); position++) {
      const slot = position % SIZE;
      for (let ch = 0; ch < 2; ch++) {
        const original = input.getInt16(dataStart + position * 4 + ch * 2, true);
        const estimate = Math.round(sum[ch][slot] / weight[slot]);
        // 両成分を PCM の範囲内に収め、加算時に元の値へ戻せるようにする。
        const harmonic = Math.max(-32768, original - 32767, Math.min(32767, original + 32768, estimate));
        out.setInt16(44 + position * 4 + ch * 2, stem === 'harmonic' ? harmonic : original - harmonic, true);
        sum[ch][slot] = 0;
      }
      weight[slot] = 0;
    }
    frames.delete(index - 2);
    // 変換済みのフレームは中央値に必要な振幅だけを残す。
    current.channels = null;
    if (index % 32 === 31) yield;
  }
}
