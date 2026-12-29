import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort } from '../src/platform/voicevox-http-port.js';
import { createWindowsSpeechPort } from '../src/platform/windows-speech-port.js';
import { buildWindowsSpeechHelper } from '../src/platform/windows-speech-build.js';
import { createSpeechGeneration } from '../src/application/speech-generation.js';
import { inspectSpeechSignal, joinSpeechWaves, processSpeechWave, speechSpeakerLanguage } from '../src/domain/speech-plan.js';

if (process.platform !== 'win32' || process.argv[2] !== '--verify-local-speech' || process.argv.length !== 3) {
  throw new Error('Windowsでの明示実行が必要です。');
}
const signal = AbortSignal.timeout(180000);
const isolated = createTestUserDataEnvironment(process.cwd());
const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
  authorize: async () => false, checkCapacity: async () => { throw new Error('取得は禁止されています。'); } });
const runtime = createManagedVoicevoxRuntime({ installer });
const results = {};
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

async function verifySegments(name, synthesize, segments) {
  const waves = [];
  const generate = createSpeechGeneration({ synthesize: async (segment, options) => {
    const bytes = await synthesize(segment, options);
    assert.notEqual(inspectSpeechSignal(bytes).outcome, 'failed');
    waves.push({ bytes, pauseMs: segment.pauseMs });
    return bytes;
  }, save: async value => value });
  const processing = { trimSilence: true, noiseGate: true, normalize: true };
  const output = await generate(segments, { signal, processing });
  assert.equal(waves.length, segments.length);
  assert.notEqual(digest(waves[0].bytes), digest(waves[1].bytes));
  const joined = joinSpeechWaves(waves);
  const header = new DataView(joined.buffer);
  const rate = header.getUint32(24, true), channels = header.getUint16(22, true);
  const first = joinSpeechWaves([{ bytes: waves[0].bytes, pauseMs: 0 }]);
  const silenceStart = first.length;
  const silenceLength = Math.round(rate * segments[0].pauseMs / 1000) * channels * 2;
  assert.ok(joined.subarray(silenceStart, silenceStart + silenceLength).every(byte => byte === 0));
  assert.deepEqual(output.bytes, processSpeechWave(joined, processing));
  const observation = inspectSpeechSignal(output.bytes);
  assert.notEqual(observation.outcome, 'failed');
  results[name] = { segments: waves.length, sampleRate: rate, channels, insertedPauseMs: segments[0].pauseMs,
    outputBytes: output.bytes.length, signal: observation.outcome };
}

try {
  const origin = await runtime.origin({ signal });
  const speakers = await createVoicevoxSpeakerListPort({ origin })({ signal });
  const first = speakers[0], second = speakers.find(speaker => speaker.name.split(' / ')[0] !== first?.name.split(' / ')[0]);
  if (!first || !second) throw new Error('VOICEVOXの複数話者がありません。');
  await verifySegments('voicevox', createVoicevoxHttpPort({ origin }), [
    { text: 'これは合成音声の試験です。', speaker: first.id, pauseMs: 500 },
    { text: '別の話者で間隔を確認します。', speaker: second.id, pauseMs: 0 }
  ]);
  const synthesize = createVoicevoxHttpPort({ origin });
  const base = { text: '音声の速度と抑揚を比較するための合成試験です。', speaker: first.id };
  const normal = await synthesize(base, { signal });
  const slow = await synthesize({ ...base, settings: { speed: 0.75, pitch: -0.05, intonation: 0.8, volume: 0.7 } }, { signal });
  const fast = await synthesize({ ...base, settings: { speed: 1.3, pitch: 0.05, intonation: 1.2, volume: 1.1 } }, { signal });
  assert.ok(slow.length > normal.length && normal.length > fast.length);
  assert.equal(new Set([normal, slow, fast].map(digest)).size, 3);
  for (const wave of [normal, slow, fast]) assert.notEqual(inspectSpeechSignal(wave).outcome, 'failed');
  results.prosody = { normalBytes: normal.length, slowBytes: slow.length, fastBytes: fast.length,
    signal: 'pass', subjectiveNaturalness: 'unassessed' };
  const helper = buildWindowsSpeechHelper({ outputPath: path.join(isolated.root, 'windows-speech.exe') });
  const windows = createWindowsSpeechPort({ spawn, resolveExecutable: () => helper });
  const voices = await windows.list({ signal });
  const english = voices.find(voice => speechSpeakerLanguage(voice, 'windows')?.startsWith('en'));
  const japanese = voices.find(voice => speechSpeakerLanguage(voice, 'windows')?.startsWith('ja'));
  if (english && japanese) {
    await verifySegments('windows', windows.synthesize, [
      { backend: 'windows', text: 'This is a synthetic speech test.', speaker: english.id, pauseMs: 500 },
      { backend: 'windows', text: '日本語の音声を確認します。', speaker: japanese.id, pauseMs: 0 }
    ]);
  } else {
    results.windows = { status: 'unavailable', reason: '英語と日本語の両方の話者が必要です。' };
  }
} finally {
  try { await runtime.close(); } finally { isolated.cleanup(); }
  console.log(JSON.stringify(results));
}
