const rate = 24000;
const scales = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
const progressions = [[0, 4, 5, 3], [0, 3, 4, 0], [5, 3, 0, 4]];

// 説明から編曲の密度と拍の置き方を選ぶ。明示した調性・テンポ・音色は保持する。
export function resolveMusicArrangement(prompt) {
  if (typeof prompt !== 'string' || prompt.length > 2000) throw new TypeError('Invalid music description.');
  const text = prompt.normalize('NFKC').toLowerCase();
  if (/\b(?:not|without|avoid)\b|ではない|しない|なし|避け/u.test(text)) return { density: 'default', pulse: 'default' };
  const calm = /静か|穏やか|落ち着|ゆったり|\b(?:calm|quiet|gentle|soft)\b/u.test(text);
  const active = /活発|元気|躍動|にぎやか|\b(?:energetic|upbeat|lively)\b/u.test(text);
  const syncopated = /裏拍|シンコペ|\b(?:syncopat(?:ed|ion)|offbeat)\b/u.test(text);
  const steady = /一定の拍|規則的|\b(?:steady|straight)\b/u.test(text);
  return { density: calm === active ? 'default' : calm ? 'sparse' : 'active',
    pulse: syncopated === steady ? 'default' : syncopated ? 'syncopated' : 'steady' };
}

// 生成条件とシードから、再現可能な伴奏の音符列を作る。
export function createMusicPlan(input) {
  if (!input || typeof input !== 'object' || Object.keys(input).some(k =>
    !['prompt', 'duration', 'bpm', 'key', 'mode', 'style', 'seed', 'volume', 'loop'].includes(k))) throw new TypeError('Invalid music request.');
  const { prompt, duration, bpm, key, mode, style, seed, volume, loop } = input;
  if (typeof prompt !== 'string' || prompt.length > 2000 || !Number.isFinite(duration) || duration < 4 || duration > 60
      || !Number.isSafeInteger(bpm) || bpm < 60 || bpm > 180 || !Number.isSafeInteger(key) || key < 48 || key > 72
      || !Object.hasOwn(scales, mode) || !['ambient', 'acoustic', 'electronic'].includes(style)
      || !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff || !Number.isFinite(volume) || volume < 0 || volume > 0.8
      || typeof loop !== 'boolean') throw new TypeError('Invalid music conditions.');
  let state = seed ^ 2166136261;
  for (const char of prompt) state = Math.imul(state ^ char.codePointAt(0), 16777619) >>> 0;
  const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
  const scale = scales[mode], progression = progressions[Math.floor(random() * progressions.length)];
  const arrangement = resolveMusicArrangement(prompt);
  const beat = 60 / bpm, notes = [];
  const pitch = degree => key + scale[degree % 7] + 12 * Math.floor(degree / 7);
  const add = (stem, midi, start, length, velocity) => {
    if (start < duration) notes.push({ stem, midi, start, duration: Math.min(length, duration - start), velocity });
  };
  for (let bar = 0; bar * 4 * beat < duration; bar++) {
    const root = progression[bar % progression.length], start = bar * 4 * beat;
    for (const offset of [0, 2, 4]) add('harmony', pitch(root + offset), start, 4 * beat * 0.97, 0.22);
    for (let step = 0; step < 4; step++) {
      if ((arrangement.density !== 'sparse' || step % 2 === 0) && (style !== 'ambient' || step % 2 === 0)) {
        add('bass', pitch(root) - 12, start + step * beat, beat * 0.8, arrangement.density === 'sparse' ? 0.35 : 0.5);
      }
      const melody = arrangement.density === 'sparse' ? step % 2 === 0
        : arrangement.density === 'active' || arrangement.pulse === 'steady' || style === 'electronic' || random() > 0.28;
      if (melody) {
        const degree = root + [0, 2, 4, 6][Math.floor(random() * 4)];
        const offset = arrangement.pulse === 'syncopated' && step % 2 === 1 ? beat * 0.5 : 0;
        const length = arrangement.density === 'sparse' ? beat * 1.5 : beat * (style === 'ambient' ? 1.5 : 0.75);
        add('melody', pitch(degree) + 12, start + step * beat + offset, length, arrangement.density === 'sparse' ? 0.2 : 0.3);
        if (arrangement.density === 'active' && !(arrangement.pulse === 'syncopated' && step % 2 === 1)) {
          add('melody', pitch(degree) + 12, start + step * beat + beat * 0.5, beat * 0.25, 0.16);
        }
      }
    }
  }
  return { ...input, arrangement, notes };
}

export function renderMusicStems(settings) {
  const plan = createMusicPlan(settings);
  const { notes, duration, style, volume, loop } = plan;
  if (!Array.isArray(notes) || notes.length > 1500 || !Number.isFinite(duration) || duration < 4 || duration > 60) {
    throw new TypeError('Invalid music score.');
  }
  const length = Math.round(duration * rate);
  const stems = Object.fromEntries(['harmony', 'bass', 'melody'].map(name => [name, new Float32Array(length)]));
  for (const note of notes) {
    if (!Object.hasOwn(stems, note.stem) || !Number.isSafeInteger(note.midi) || note.midi < 24 || note.midi > 108
        || !Number.isFinite(note.start) || !Number.isFinite(note.duration) || note.start < 0 || note.duration <= 0
        || note.start + note.duration > duration + 0.001 || !Number.isFinite(note.velocity) || note.velocity < 0 || note.velocity > 1) {
      throw new TypeError('Invalid music note.');
    }
    const samples = stems[note.stem], begin = Math.round(note.start * rate);
    const count = Math.min(Math.round(note.duration * rate), length - begin);
    const frequency = 440 * 2 ** ((note.midi - 69) / 12);
    const attack = Math.max(1, Math.min(count / 4, rate * (style === 'ambient' ? 0.12 : 0.008)));
    const release = Math.max(1, Math.min(count / 3, rate * 0.08));
    for (let i = 0; i < count; i++) {
      const phase = 2 * Math.PI * frequency * i / rate;
      const harmonic = style === 'electronic' ? 0.32 * Math.sin(2 * phase) + 0.13 * Math.sin(3 * phase)
        : style === 'acoustic' ? 0.24 * Math.sin(2 * phase) * Math.exp(-3 * i / rate) : 0.12 * Math.sin(2 * phase);
      const envelope = Math.min(1, i / attack, (count - 1 - i) / release);
      samples[begin + i] += (Math.sin(phase) + harmonic) * envelope * note.velocity * volume;
    }
  }
  function encode(samples) {
    const bytes = new Uint8Array(44 + length * 2), view = new DataView(bytes.buffer);
    const put = (offset, text) => bytes.set([...text].map(c => c.charCodeAt(0)), offset);
    put(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); put(8, 'WAVEfmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true);
    view.setUint16(34, 16, true); put(36, 'data'); view.setUint32(40, length * 2, true);
    const fade = Math.round(rate * (loop ? 0.008 : 0.04));
    for (let i = 0; i < length; i++) {
      const envelope = Math.min(1, i / fade, (length - 1 - i) / fade);
      view.setInt16(44 + 2 * i, Math.round(Math.max(-1, Math.min(1, samples[i] * envelope)) * 32767), true);
    }
    return bytes;
  }
  const mix = new Float32Array(length);
  for (const samples of Object.values(stems)) for (let i = 0; i < length; i++) mix[i] += samples[i];
  return { mix: encode(mix), stems: Object.fromEntries(Object.entries(stems).map(([name, samples]) => [name, encode(samples)])) };
}
