import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { freemem } from 'node:os';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { createGeneratedImageStorage } from '../src/platform/generated-image-storage.js';
import { createAudioGalleryStorage } from '../src/platform/audio-gallery-storage.js';
import { createGeneratedVideoStorage } from '../src/platform/generated-video-storage.js';
import { createMediaCompositionRuntime } from '../src/composition/media-composition-runtime.js';
import { createCpuMediaProcessRunner } from '../src/composition/cpu-media-process-runner.js';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { createStoryboardPreparation } from '../src/application/storyboard-preparation.js';
import { inspectVideoSubtitleCues } from '../src/application/video-quality-assessment.js';
import { createMusicGeneration } from '../src/application/music-generation.js';
import { createSpeechGeneration } from '../src/application/speech-generation.js';
import { synthesizeSoundEffect } from '../src/domain/sound-effect.js';
import { replaceCompositionAudio } from '../src/domain/media-composition.js';
import { createManagedAssetRuntime } from '../src/composition/managed-asset-runtime.js';
import { createManagedVoicevoxRuntime } from '../src/composition/voicevox-runtime.js';
import { createVoicevoxHttpPort, createVoicevoxSpeakerListPort } from '../src/platform/voicevox-http-port.js';

const [ffmpeg, ffprobe, mode, imageRoot, imageId] = process.argv.slice(2);
if (![ffmpeg, ffprobe].every(file => typeof file === 'string' && path.isAbsolute(file))) throw new TypeError('FFmpeg paths required.');
if (mode && !(mode === '--approved-voicevox' && !imageRoot && !imageId)
    && (mode !== '--approved-image' || !imageRoot || !imageId)) throw new TypeError('Invalid smoke arguments.');
const isolated = createTestUserDataEnvironment(process.cwd()), run = promisify(execFile);
const signal = AbortSignal.timeout(mode ? 600000 : 60000);
let voiceRuntime;
try {
  const png = path.join(isolated.root, 'source.png'), wav = path.join(isolated.root, 'source.wav'), mp4 = path.join(isolated.root, 'source.mp4');
  const generate = args => run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', ...args], { signal, windowsHide: true, timeout: 60000 });
  await generate(['-f', 'lavfi', '-i', 'color=c=blue:s=320x240', '-frames:v', '1', '-threads', '1', png]);
  await generate(['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=24000', '-t', '2', '-c:a', 'pcm_s16le', wav]);
  await generate(['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-t', '2', '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', mp4]);
  // CPU 枠を一つに制限し、並行する実プローブが順番に完了することを確認する。
  const singleCpu = createCpuMediaProcessRunner({ observe: () => ({ freeRam: freemem(), cpuSlots: 1, gpus: [] }) });
  const probes = await Promise.all(Array.from({ length: 3 }, () => singleCpu(ffprobe,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', mp4], { signal, timeout: 30000 })));
  for (const probe of probes) assert.ok(Number(JSON.parse(probe.stdout).format.duration) > 1);
  const canRead = () => true;
  const imageStore = createGeneratedImageStorage({ root: path.join(isolated.root, 'generated-images') });
  const audioStore = createAudioGalleryStorage({ root: path.join(isolated.root, 'audio-gallery'), canRead });
  const videoStore = createGeneratedVideoStorage({ root: path.join(isolated.root, 'generated-videos'), canRead });
  let imageBytes = await readFile(png);
  if (mode === '--approved-image') {
    const workspace = path.resolve('runtime/managed-sdxl-evaluation-workspace');
    const root = path.resolve(imageRoot);
    const parent = path.dirname(root);
    if (path.dirname(parent) !== workspace || path.basename(root) !== 'generated-images'
        || !/^product-evaluation-[a-f0-9-]{36}$/u.test(path.basename(parent))
        || await realpath(root) !== root || (await lstat(root)).isSymbolicLink()) throw new Error('Invalid evaluation image root.');
    const ledger = (await readFile('runtime/approved-lora-evaluation.jsonl', 'utf8')).trim().split(/\r?\n/u).map(JSON.parse);
    const entry = ledger.find(record => record.phase === 'image' && record.id === imageId);
    if (!entry || await readFile(path.join(parent, '.ataraxia-evaluation-owner'), 'utf8') !== 'ataraxia-image-evaluation-v1') {
      throw new Error('Unrecorded evaluation image.');
    }
    const recorded = await createGeneratedImageStorage({ root }).read(imageId);
    if (recorded.metadata.sha256 !== entry.sha256) throw new Error('Evaluation image fingerprint mismatch.');
    imageBytes = recorded.bytes;
  }
  const image = await imageStore.importReference(imageBytes);
  const audio = await audioStore.save(await readFile(wav), { kind: 'audio', label: 'synthetic', source: 'imported' });
  const video = await videoStore.save({ file: mp4 });
  const runtime = createMediaCompositionRuntime({ directory: isolated.root, canRead, ffmpeg, ffprobe,
    run: createCpuMediaProcessRunner() });
  const ref = { kind: 'image', id: image.id, sha256: image.sha256 };
  const composition = { width: 640, height: 360, scenes: [
    { source: ref, duration: 1 }, { source: video, start: 0.5, duration: 1 }
  ], audio: [{ source: audio, start: 0.2, gain: 0.5 }], subtitles: [{ start: 0.2, end: 1.5, text: '合成確認' }] };
  const result = await runtime.render(composition, { signal });
  const saved = await videoStore.read(result);
  const metadata = await createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root }).probe(saved.path);
  assert.equal(metadata.streams.find(item => item.codec_type === 'video').width, 640);
  assert.ok(metadata.streams.some(item => item.codec_type === 'audio'));
  assert.ok(metadata.streams.some(item => item.codec_type === 'subtitle'));
  const wave = await readFile(wav);
  const save = (bytes, details, options) => audioStore.save(bytes, details, options);
  const effect = await save(synthesizeSoundEffect({ kind: 'sweep', durationMs: 800, volume: 0.3, seed: 1, loop: false }),
    { kind: 'audio', label: 'synthetic effect', source: 'effect' });
  const replacement = replaceCompositionAudio(composition, 0, effect);
  const replacedFile = await videoStore.read(await runtime.render(replacement, { signal }));
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const replacedInfo = await processing.probe(replacedFile.path, { signal });
  assert.equal(replacedInfo.streams.find(item => item.codec_type === 'video').width, 640);
  assert.match(await processing.readSubtitleText(replacedFile.path, { signal }), /合成確認/u);
  const decodeAudio = file => run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-i', file,
    '-map', '0:a:0', '-f', 'f32le', '-ac', '1', '-ar', '24000', 'pipe:1'],
  { signal, windowsHide: true, encoding: 'buffer', maxBuffer: 1024 * 1024, timeout: 30000 });
  assert.notDeepEqual((await decodeAudio(saved.path)).stdout, (await decodeAudio(replacedFile.path)).stdout);
  let synthesize = async () => wave, speakers = [1, 2];
  if (mode === '--approved-voicevox') {
    const installer = createManagedAssetRuntime({ root: path.resolve('runtime/managed-media-evaluation-assets'),
      authorize: async () => false, checkCapacity: async () => { throw new Error('取得は禁止されています。'); } });
    voiceRuntime = createManagedVoicevoxRuntime({ installer });
    const origin = await voiceRuntime.origin({ signal });
    const styles = await createVoicevoxSpeakerListPort({ origin })({ signal });
    if (styles.length < 2) throw new Error('読み上げスタイルが不足しています。');
    speakers = [styles[0].id, styles[1].id]; synthesize = createVoicevoxHttpPort({ origin });
  }
  const prepare = createStoryboardPreparation({ verifySource: runtime.verifySource,
    speech: createSpeechGeneration({ synthesize, save: async output => output }),
    music: createMusicGeneration({ sing: async () => { throw new Error('Unexpected singing request.'); }, save: async output => output }),
    saveAudio: save, readAudio: audioStore.read });
  const trailer = await prepare({ width: 640, height: 360, scenes: [
    { source: ref, duration: 10, narration: {
      text: mode ? '合成場面一です。' : '合成場面一です。\n続きの字幕です。', speaker: speakers[0] } },
    { source: video, start: 0.5, duration: 1 },
    { source: ref, duration: 9 }, { source: ref, duration: 10, narration: { text: '合成場面四です。', speaker: speakers[1] } }
  ], music: { prompt: 'Synthetic trailer', duration: 30, bpm: 100, key: 60, mode: 'major',
    style: 'ambient', seed: 1, volume: 0.4, loop: false }, effect: { source: effect, start: 10, gain: 0.2 } }, { signal });
  if (!mode) assert.deepEqual(trailer.subtitles.slice(0, 2), [
    { start: 0, end: 2, text: '合成場面一です。' }, { start: 2, end: 4, text: '続きの字幕です。' }
  ]);
  const trailerRef = await runtime.render(trailer, { signal });
  const trailerFile = await videoStore.read(trailerRef);
  const trailerInfo = await createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root }).probe(trailerFile.path);
  assert.ok(Math.abs(Number(trailerInfo.format.duration) - 30) < 0.15);
  assert.ok(trailerInfo.streams.some(item => item.codec_type === 'audio'));
  assert.ok(trailerInfo.streams.some(item => item.codec_type === 'subtitle'));
  const trailerProcessing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const packets = await trailerProcessing.readSubtitlePackets(trailerFile.path, { signal });
  const cueEvidence = inspectVideoSubtitleCues(trailerInfo.streams, packets);
  assert.equal(cueEvidence.status, 'pass');
  assert.equal(cueEvidence.count, mode ? 2 : 3);
  const displayed = packets.filter(packet => Number(packet.size) > 2);
  assert.equal(displayed.length, trailer.subtitles.length);
  for (const [index, packet] of displayed.entries()) {
    const cue = trailer.subtitles[index];
    assert.ok(Math.abs(Number(packet.pts_time) - cue.start) < 0.05);
    assert.ok(Math.abs(Number(packet.pts_time) + Number(packet.duration_time) - cue.end) < 0.05);
  }
  // 同時に重なる音声が大きくても、出力のピークを飽和させない。
  const loudRef = await runtime.render({ width: 640, height: 360, scenes: [{ source: ref, duration: 1 }],
    audio: Array.from({ length: 8 }, () => ({ source: audio, start: 0, gain: 2 })) }, { signal });
  const loudFile = await videoStore.read(loudRef);
  const decoded = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-i', loudFile.path,
    '-map', '0:a:0', '-f', 'f32le', '-ac', '1', '-ar', '24000', 'pipe:1'],
  { signal, windowsHide: true, encoding: 'buffer', maxBuffer: 1024 * 1024, timeout: 30000 });
  let peak = 0;
  for (let offset = 0; offset + 4 <= decoded.stdout.length; offset += 4) peak = Math.max(peak, Math.abs(decoded.stdout.readFloatLE(offset)));
  assert.ok(peak > 0.5 && peak <= 1, 'Mixed audio peak exceeds the output limit: ' + peak);
  // 端数フレームを持つ短い場面でも、丸め誤差を場面ごとに累積させない。
  const shortRef = await runtime.render({ width: 640, height: 360,
    scenes: Array.from({ length: 16 }, (_, index) => ({ source: index % 2 ? video : ref, duration: 0.06 })) }, { signal });
  const shortFile = await videoStore.read(shortRef);
  const shortInfo = await trailerProcessing.probe(shortFile.path, { signal });
  assert.ok(Math.abs(Number(shortInfo.format.duration) - 0.96) <= 0.04);
  // 動画の開始位置を変えた場面と静止画の切替を実出力から照合する。
  const montage = await runtime.render({ width: 640, height: 360, scenes: [
    { source: video, start: 0, duration: 0.8 }, { source: video, start: 0.8, duration: 0.8 },
    { source: ref, duration: 0.8 }
  ] }, { signal });
  const montageFile = await videoStore.read(montage);
  const sample = async (file, time, scale = false) => (await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error',
    '-ss', String(time), '-i', file, '-frames:v', '1', '-vf',
    (scale ? 'scale=640:360:force_original_aspect_ratio=decrease,pad=640:360:(ow-iw)/2:(oh-ih)/2,' : '') + 'scale=32:18',
    '-threads', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
  { signal, windowsHide: true, encoding: 'buffer', maxBuffer: 1024 * 1024 })).stdout;
  const distance = (a, b) => {
    assert.equal(a.length, 32 * 18 * 3); assert.equal(b.length, a.length);
    return a.reduce((sum, value, index) => sum + Math.abs(value - b[index]), 0) / a.length;
  };
  const actual = await Promise.all([0.12, 0.92, 1.72].map(time => sample(montageFile.path, time)));
  const expected = await Promise.all([sample(mp4, 0.12, true), sample(mp4, 0.92, true), sample(png, 0, true)]);
  for (let index = 0; index < actual.length; index++) assert.ok(distance(actual[index], expected[index]) < 15);
  assert.ok(distance(actual[0], expected[0]) < distance(actual[0], expected[1]));
  assert.ok(distance(actual[1], expected[1]) < distance(actual[1], expected[0]));
  assert.ok(distance(actual[0], actual[2]) > 20 && distance(actual[1], actual[2]) > 20);
  console.log(JSON.stringify({ result: 'pass', scenes: 4, trailerSeconds: 30, audio: true, subtitles: true, subtitleCues: cueEvidence.count,
    mixedAudioPeak: peak, audioReplacement: true, videoMontage: true, cpuQueuedProbes: probes.length,
    shortSceneSeconds: Number(shortInfo.format.duration), approvedImage: mode === '--approved-image',
    narration: voiceRuntime ? 'voicevox' : 'synthetic-wave', music: 'procedural' }));
} finally { try { await voiceRuntime?.close(); } finally { isolated.cleanup(); } }
