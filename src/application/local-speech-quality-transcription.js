// 文字起こしは明示選択されたローカルの KoboldCpp に限定する。
export function createLocalSpeechQualityTranscription({ getProfile, transcribe } = {}) {
  if (![getProfile, transcribe].every(port => typeof port === 'function')) throw new TypeError('Transcription ports are required.');
  function profile(value) {
    let url;
    try { url = new URL(value?.api_server); } catch { throw new TypeError('A local transcription profile is required.'); }
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/gu, ''), parts = host.split('.');
    const local = host === 'localhost' || host === '::1' || (parts.length === 4
      && parts.every(part => /^\d{1,3}$/u.test(part) && Number(part) <= 255) && Number(parts[0]) === 127);
    if (value.protocol !== 'koboldcpp' || !local || url.protocol !== 'http:' || url.username || url.password || url.search || url.hash) {
      throw new TypeError('A local KoboldCpp transcription profile is required.');
    }
    return { ...value, api_server: url.origin };
  }
  return Object.freeze({
    async check() { profile(await getProfile()); },
    async transcribe(bytes, { signal, timestamps = false } = {}) {
      const selected = profile(await getProfile());
      if (!(bytes instanceof Uint8Array) || bytes.length > 10_485_760) throw new RangeError('Speech exceeds transcription input limits.');
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 32768) binary += String.fromCharCode(...bytes.subarray(offset, offset + 32768));
      const media = { path: 'speech.wav', mime_type: 'audio/wav', byte_length: bytes.length, data_base64: btoa(binary) };
      const result = await transcribe(selected, media, { language: 'auto', signal, ...(timestamps ? { timestamps: true } : {}) });
      if (typeof result?.text !== 'string' || result.text.length > 65536 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(result.text)) {
        throw new TypeError('Invalid transcription result.');
      }
      return timestamps ? { text: result.text, segments: result.segments } : result.text;
    }
  });
}
