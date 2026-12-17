import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAudioTranscriptionHttpPort } from '../src/platform/audio-transcription-http-port.js';
import { runWhisperLocalEvaluation, validateSyntheticWav } from './support/whisper-local-evaluation.js';

const execute = promisify(execFile);
const script = fileURLToPath(new URL('../scripts/New-AtaraxiaSyntheticSpeech.ps1', import.meta.url));

async function synthesize() {
  if (process.platform !== 'win32' || !process.env.SystemRoot) throw new Error('WINDOWS_SPEECH_UNAVAILABLE');
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await execute(powershell, ['-NoProfile', '-NonInteractive', '-File', script],
    { encoding: 'utf8', timeout: 30_000, maxBuffer: 15_000_000, windowsHide: true });
  const encoded = stdout.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/u.test(encoded)) throw new Error('SYNTHESIS_OUTPUT_INVALID');
  return Buffer.from(encoded, 'base64');
}

let stage = 'ENDPOINT_VALIDATION';
try {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--check-synthesis') {
    stage = 'SPEECH_SYNTHESIS';
    const bytes = validateSyntheticWav(await synthesize());
    console.log(JSON.stringify({ result: 'pass', sample_bytes: bytes.length, wav: true, transcript_content_recorded: false }));
  } else {
    if (args.length) throw new TypeError('Unsupported arguments.');
    const result = await runWhisperLocalEvaluation({ apiServer: process.env.ATARAXIA_WHISPER_API_SERVER,
      synthesize: async () => { stage = 'SPEECH_SYNTHESIS'; return synthesize(); },
      transcribe: async (...args) => { stage = 'TRANSCRIPTION_REQUEST'; return createAudioTranscriptionHttpPort()(...args); } });
    console.log(JSON.stringify({ result: result.passed ? 'pass' : 'fail', ...result }));
    if (!result.passed) process.exitCode = 1;
  }
} catch {
  // Transport and process errors may contain response content. Never print them.
  console.error(JSON.stringify({ result: 'fail', error_code: `WHISPER_${stage}_FAILED`, transcript_content_recorded: false }));
  process.exitCode = 1;
}
