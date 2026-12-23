const TARGET_RATE = 16_000;
const MAX_SECONDS = 60;

function createWave(samples, sourceRate) {
  const outputCount = Math.floor(samples.length * TARGET_RATE / sourceRate);
  if (outputCount < 1) throw new RangeError('Microphone recording contains no audio samples.');
  const bytes = new Uint8Array(44 + outputCount * 2);
  const view = new DataView(bytes.buffer);
  const writeAscii = (value, offset) => { for (let index = 0; index < value.length; index += 1) bytes[offset + index] = value.charCodeAt(index); };
  writeAscii('RIFF', 0); view.setUint32(4, bytes.length - 8, true); writeAscii('WAVE', 8);
  writeAscii('fmt ', 12); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, TARGET_RATE, true); view.setUint32(28, TARGET_RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); writeAscii('data', 36);
  view.setUint32(40, outputCount * 2, true);
  for (let index = 0; index < outputCount; index += 1) {
    const position = index * sourceRate / TARGET_RATE;
    const left = Math.floor(position); const right = Math.min(left + 1, samples.length - 1);
    const fraction = position - left;
    const sample = Math.max(-1, Math.min(1, samples[left] * (1 - fraction) + samples[right] * fraction));
    view.setInt16(44 + index * 2, sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

export function createChromiumMicrophoneAdapter({
  mediaDevices = globalThis.navigator?.mediaDevices,
  audioContextFactory = () => {
    const Constructor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Constructor) throw new TypeError('Web Audio capture is unavailable.');
    return new Constructor();
  },
  maximumDurationMs = MAX_SECONDS * 1000,
  setTimeoutImpl = globalThis.setTimeout,
  clearTimeoutImpl = globalThis.clearTimeout,
} = {}) {
  if (typeof mediaDevices?.getUserMedia !== 'function' || typeof audioContextFactory !== 'function'
      || !Number.isSafeInteger(maximumDurationMs) || maximumDurationMs < 1000 || maximumDurationMs > MAX_SECONDS * 1000
      || typeof setTimeoutImpl !== 'function' || typeof clearTimeoutImpl !== 'function') {
    throw new TypeError('Chromium microphone adapter configuration is invalid.');
  }
  let stream; let context; let source; let processor; let timer;
  let chunks = []; let sampleCount = 0; let recording = false; let starting = false; let finalizePromise;
  let currentOnLimit;

  async function finalize() {
    if (finalizePromise) return finalizePromise;
    if (!recording || !context) throw new TypeError('No microphone recording is active.');
    recording = false;
    if (timer !== undefined) clearTimeoutImpl(timer);
    timer = undefined;
    if (processor) processor.onaudioprocess = null;
    try { source?.disconnect(); } catch { /* The node may already be disconnected. */ }
    try { processor?.disconnect(); } catch { /* The node may already be disconnected. */ }
    for (const track of stream?.getTracks?.() ?? []) track.stop();
    const all = new Float32Array(sampleCount);
    let offset = 0;
    for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
    const sampleRate = context.sampleRate;
    const close = context.close();
    chunks = []; sampleCount = 0;
    finalizePromise = Promise.resolve(close).then(() => createWave(all, sampleRate));
    return finalizePromise;
  }

  async function start({ onLimit, onFirstSample } = {}) {
    if (recording || starting || finalizePromise) throw new TypeError('Microphone recording is already active or awaiting retrieval.');
    if (onLimit !== undefined && typeof onLimit !== 'function') throw new TypeError('Maximum-duration callback must be a function.');
    if (onFirstSample !== undefined && typeof onFirstSample !== 'function') throw new TypeError('First-sample callback must be a function.');
    chunks = []; sampleCount = 0; finalizePromise = undefined; currentOnLimit = onLimit;
    starting = true;
    try {
      stream = await mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
      context = audioContextFactory();
      if (!Number.isFinite(context.sampleRate) || context.sampleRate < TARGET_RATE) throw new TypeError('Microphone sample rate is unsupported.');
      if (context.state === 'suspended') await context.resume();
      if (context.state && context.state !== 'running') throw new TypeError('Microphone audio context is unavailable.');
      source = context.createMediaStreamSource(stream);
      processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (event) => {
        if (!recording) return;
        const input = event.inputBuffer.getChannelData(0);
        const maximumSamples = Math.ceil(context.sampleRate * maximumDurationMs / 1000);
        const available = maximumSamples - sampleCount;
        if (available <= 0) { void stopForLimit(); return; }
        const chunk = new Float32Array(input.subarray(0, available));
        const firstSample = sampleCount === 0 && chunk.length > 0;
        chunks.push(chunk); sampleCount += chunk.length;
        if (firstSample) { try { onFirstSample?.(); } catch { /* 通知失敗で録音を停止しない。 */ } }
        if (chunk.length < input.length || sampleCount >= maximumSamples) void stopForLimit();
      };
      source.connect(processor);
      processor.connect(context.destination);
      recording = true;
      starting = false;
      timer = setTimeoutImpl(() => { void stopForLimit(); }, maximumDurationMs);
    } catch (error) {
      recording = false;
      starting = false;
      for (const track of stream?.getTracks?.() ?? []) track.stop();
      try { await context?.close?.(); } catch { /* Preserve setup error. */ }
      stream = undefined; context = undefined; source = undefined; processor = undefined;
      throw error;
    }
  }

  async function stopForLimit() {
    if (!recording) return;
    try {
      const wav = await finalize();
      await currentOnLimit?.(wav);
    } catch { /* Explicit stop exposes recording failures to its caller. */ }
    stream = undefined; context = undefined; source = undefined; processor = undefined;
    currentOnLimit = undefined; finalizePromise = undefined;
  }

  async function stop() {
    if (finalizePromise) return finalizePromise;
    try { return await finalize(); }
    finally {
      stream = undefined; context = undefined; source = undefined; processor = undefined;
      currentOnLimit = undefined; finalizePromise = undefined;
    }
  }

  return Object.freeze({ start, stop, get isRecording() { return recording; } });
}
