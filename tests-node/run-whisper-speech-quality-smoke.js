import { readModelStorageDirectory } from '../scripts/model-storage-directory.js';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { createProcessTreeTerminator } from '../src/platform/process-tree-termination.js';
import { createPlatformBackgroundSpawn } from '../src/platform/background-process-spawn.js';
import { buildWindowsHiddenConsoleLauncher } from '../src/platform/windows-hidden-console-launcher-build.js';
import { createKoboldCppPortOwnershipInspector } from '../src/platform/koboldcpp-port-ownership.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort } from '../src/platform/voicevox-http-port.js';
import { createAudioTranscriptionHttpPort } from '../src/platform/audio-transcription-http-port.js';
import { createLocalSpeechQualityTranscription } from '../src/application/local-speech-quality-transcription.js';
import { createSpeechQualityGeneration } from '../src/application/speech-quality-generation.js';
import { createSpeechGeneration } from '../src/application/speech-generation.js';
import { createVideoSubtitleContentAssessment } from '../src/application/video-subtitle-content-assessment.js';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { formatVideoSubtitles } from '../src/domain/video-edit.js';

async function inspectResponseShape(response) {
  const shape = { status: response.status, keys: [], segments: null };
  if (!response.ok || !response.body?.getReader) return shape;
  const reader = response.clone().body.getReader(), chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((length += value.length) > 1048576) { void reader.cancel(); return shape; }
      chunks.push(value);
    }
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (body && typeof body === 'object') shape.keys = Object.keys(body).slice(0, 30);
    if (Array.isArray(body?.segments)) shape.segments = body.segments.length;
  } catch { /* 応答本体の検証は製品の通信ポートが行う。 */ }
  finally { reader.releaseLock(); }
  return shape;
}

// 明示指定した既存資産だけを使う。モデル取得と外部接続は行わない。
const modelRoot = await realpath(readModelStorageDirectory());
const model = await realpath(path.join(modelRoot, 'whisper', 'small-ggml', 'ggml-small.bin'));
const relative = path.relative(modelRoot, model);
assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative));
assert.ok((await lstat(model)).isFile());
const executable = await realpath('runtime/koboldcpp/koboldcpp.exe');
const videoMode = process.argv[2] === '--video';
if (process.argv.length > 2 && !videoMode) throw new TypeError('Unknown smoke option.');
const videoTools = videoMode ? await Promise.all(['ATARAXIA_SMOKE_FFMPEG', 'ATARAXIA_SMOKE_FFPROBE'].map(async key => {
  const file = process.env[key];
  if (!file || !path.isAbsolute(file) || !(await lstat(file)).isFile()) throw new TypeError('Absolute FFmpeg paths are required.');
  return realpath(file);
})) : null;
const isolated = createTestUserDataEnvironment(process.cwd());
const signal = AbortSignal.timeout(180000);
let child, voice, output = '';
try {
  const reservation = createServer();
  await new Promise((resolve, reject) => { reservation.once('error', reject); reservation.listen(0, '127.0.0.1', resolve); });
  const { port } = reservation.address();
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
  const origin = `http://127.0.0.1:${port}`;
  const spawnBackend = createPlatformBackgroundSpawn({ platform: process.platform, reportChildPid: true,
    resolveWindowsLauncher: () => buildWindowsHiddenConsoleLauncher({ outputPath: path.resolve('runtime/windows/hidden-console-launcher.exe') }) });
  const inspectOwnership = createKoboldCppPortOwnershipInspector();
  assert.equal(await inspectOwnership({ port, signal }), 'unbound');
  child = spawnBackend(executable, ['--nomodel', '--skiplauncher', '--usecpu', '--host', '127.0.0.1', '--port', String(port),
    '--transcribemodel', model], { cwd: isolated.root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => { output = (output + bytes.toString()).slice(-8192); });
  const startupDeadline = Date.now() + 20000;
  let spawnError;
  child.on('error', error => { spawnError = error; });
  for (;;) {
    signal.throwIfAborted();
    if (Date.now() >= startupDeadline) throw new Error('Transcription backend readiness timed out. Startup output: ' + output);
    if (spawnError || child.exitCode !== null || child.signalCode !== null) throw new Error('Transcription backend exited before readiness.');
    try {
      const ownership = await inspectOwnership({ port, pid: child.pid, ownsPid: child.ataraxiaOwnsPid, signal });
      if (ownership === 'foreign') throw Object.assign(new Error('Transcription port is not owned.'), { code: 'FOREIGN_PORT' });
      if (ownership !== 'owned') { await delay(500, undefined, { signal }); continue; }
      const response = await fetch(origin + '/api/extra/version', { signal: AbortSignal.timeout(1000), redirect: 'error' });
      await response.body?.cancel();
      if (response.ok) break;
    } catch (error) { if (error.code === 'FOREIGN_PORT') throw error; signal.throwIfAborted(); }
    await delay(500, undefined, { signal });
  }
  const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
    authorize: async () => false, checkCapacity: async () => { throw new Error('Downloads are disabled.'); } });
  voice = createManagedVoicevoxRuntime({ installer });
  const voiceOrigin = await voice.origin({ signal });
  const speakers = await createVoicevoxSpeakerListPort({ origin: voiceOrigin })({ signal });
  const responseShapes = [];
  const transcription = createLocalSpeechQualityTranscription({ getProfile: async () => ({ protocol: 'koboldcpp', api_server: origin }),
    transcribe: createAudioTranscriptionHttpPort({ fetchImpl: async (...args) => {
      const response = await fetch(...args);
      responseShapes.push(await inspectResponseShape(response));
      return response;
    } }) });
  const generate = createSpeechGeneration({ synthesize: createVoicevoxHttpPort({ origin: voiceOrigin }), save: async output => output });
  const quality = createSpeechQualityGeneration({ generate, checkTranscription: transcription.check,
    transcribe: transcription.transcribe, now: Date.now });
  const result = await quality({ segments: [{ text: '今日は晴れています。明日は雨が降るでしょう。',
    speaker: speakers[0].id, pauseMs: 0, settings: {} }] }, { maxAttempts: 1, maxElapsedMs: 120000 }, { signal });
  assert.equal(result.status, 'pass');
  const comparison = result.best.evaluation.checks.semantic;
  const signalObservation = result.best.evaluation.checks.technical;
  let videoAssessment;
  if (videoMode) {
    const [ffmpeg, ffprobe] = videoTools;
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
    const wave = path.join(isolated.root, 'speech.wav'), subtitles = path.join(isolated.root, 'captions.srt');
    const video = path.join(isolated.root, 'captioned.mp4');
    await writeFile(wave, result.best.artifact.bytes, { flag: 'wx' });
    const duration = Number((await processing.probe(wave, { signal })).format.duration);
    assert.ok(Number.isFinite(duration) && duration > 0 && duration < 120);
    await writeFile(subtitles, formatVideoSubtitles([{ start: 0, end: Math.floor(duration * 1000) / 1000,
      text: '今日は晴れています。明日は雨が降るでしょう。' }]), { flag: 'wx', encoding: 'utf8' });
    await promisify(execFile)(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
      '-i', 'color=c=black:s=320x240:r=25', '-i', wave, '-i', subtitles, '-map', '0:v', '-map', '1:a', '-map', '2:s',
      '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-c:s', 'mov_text', '-t', String(duration), video],
    { signal, windowsHide: true, timeout: 30000 });
    const fingerprint = async () => createHash('sha256').update(await readFile(video)).digest('hex');
    const hash = await fingerprint(), streams = (await processing.probe(video, { signal })).streams;
    const assess = createVideoSubtitleContentAssessment({ readText: processing.readSubtitleText,
      readPcm: processing.readVideoAudioActivity, checkTranscription: transcription.check, transcribe: transcription.transcribe });
    videoAssessment = await assess({ path: video, streams }, { signal, verify: async () => assert.equal(await fingerprint(), hash) });
    assert.equal(videoAssessment.outcome, 'pass');
  }
  console.log(JSON.stringify({ result: 'pass', backend: 'KoboldCpp CPU', model: 'Whisper small',
    synthesis: 'VOICEVOX CPU', comparison, signalObservation, attempts: result.candidates.length, responseShapes, ...(videoAssessment ? { videoAssessment } : {}) }));
} finally {
  try { await voice?.close(); }
  finally {
    if (child?.pid) await createProcessTreeTerminator()(child);
    await isolated.cleanup();
  }
}
