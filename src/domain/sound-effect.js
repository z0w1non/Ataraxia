const rate = 24000;

// 音色と長さだけを受け取り、外部実行や音声資産を必要としない。
export function validateSoundEffectSettings(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)
      || Object.keys(settings).some(key => !['kind', 'durationMs', 'volume', 'seed', 'loop'].includes(key))) {
    throw new TypeError('Invalid sound effect settings.');
  }
  const { kind, durationMs, volume, seed, loop } = settings;
  if (!['tone', 'sweep', 'noise'].includes(kind) || !Number.isSafeInteger(durationMs)
      || durationMs < 100 || durationMs > 30000 || !Number.isFinite(volume) || volume < 0 || volume > 0.8
      || !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || typeof loop !== 'boolean') {
    throw new RangeError('Invalid sound effect settings.');
  }
  return { kind, durationMs, volume, seed, loop };
}

export function synthesizeSoundEffect(settings) {
  const { kind, durationMs, volume, seed, loop } = validateSoundEffectSettings(settings);
  const count = Math.round(durationMs * rate / 1000);
  const bytes = new Uint8Array(44 + count * 2), view = new DataView(bytes.buffer);
  const put = (offset, text) => bytes.set([...text].map(char => char.charCodeAt(0)), offset);
  put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVEfmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  put(36, 'data'); view.setUint32(40, count * 2, true);
  let random = seed || 0x6d2b79f5, first = 0;
  const fade = Math.min(Math.round(rate * 0.02), Math.floor(count / 4));
  const seconds = count / rate;
  const baseCycles = kind === 'sweep' ? 660 * seconds : 440 * seconds;
  const correction = loop ? Math.round(baseCycles) - baseCycles : 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    let sample;
    if (kind === 'noise') {
      random ^= random << 13; random ^= random >>> 17; random ^= random << 5;
      sample = (random >>> 0) / 0x80000000 - 1;
      if (i === 0) first = sample;
      if (loop && i >= count - fade) {
        const blend = (i - (count - fade)) / (fade - 1);
        sample = sample * (1 - blend) + first * blend;
      }
    } else {
      const cycles = (kind === 'sweep' ? 220 * t + 440 * t * t / seconds : 440 * t) + correction * i / count;
      sample = Math.sin(2 * Math.PI * cycles);
    }
    const envelope = loop ? 1 : Math.min(1, i / fade, (count - 1 - i) / fade);
    view.setInt16(44 + 2 * i, Math.round(sample * volume * envelope * 32767), true);
  }
  return bytes;
}
