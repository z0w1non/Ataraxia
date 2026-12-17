import { createAudioTranscriptionApplication } from '../../src/application/media-tools-application.js';
import { containsExpectedWhisperPhrase } from '../../src/domain/audio-transcription-result.js';

export function validateSyntheticWav(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 44 || bytes.length > 10_485_760
      || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
    throw new TypeError('Synthetic WAV sample is invalid.');
  }
  return bytes;
}

export async function runWhisperLocalEvaluation({ apiServer, synthesize, transcribe, now = Date.now } = {}) {
  let url;
  try { url = new URL(apiServer); } catch { throw new TypeError('An explicit HTTP loopback endpoint is required.'); }
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname) || url.username || url.password
      || url.pathname !== '/' || url.search || url.hash) throw new TypeError('An explicit HTTP loopback endpoint is required.');
  if (typeof synthesize !== 'function' || typeof transcribe !== 'function' || typeof now !== 'function') {
    throw new TypeError('Whisper evaluation ports are required.');
  }
  const started = now();
  const bytes = validateSyntheticWav(await synthesize());
  const application = createAudioTranscriptionApplication({ getProfile: async () => ({ protocol: 'koboldcpp', api_server: url.origin }), transcribe });
  const result = await application.transcribe({ language: 'en', media: { path: 'synthetic/whisper-evaluation.wav',
    mime_type: 'audio/wav', data_base64: bytes.toString('base64'), byte_length: bytes.length } });
  return { passed: containsExpectedWhisperPhrase(result.transcript), sample_bytes: bytes.length,
    transcript_characters: result.transcript.length, transcript_content_recorded: false, elapsed_ms: Math.max(0, now() - started) };
}
