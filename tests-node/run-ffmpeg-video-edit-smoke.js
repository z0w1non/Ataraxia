import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { createVideoEditRuntime } from '../src/composition/video-edit-runtime.js';
import { inspectVideoSubtitleCues } from '../src/application/video-quality-assessment.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';
import { createFfmpegVideoFrames } from '../src/platform/ffmpeg-video-frames.js';
import { readFile } from 'node:fs/promises';

// 明示指定された既存の実行物と、所有する合成素材だけを使用する。
const [ffmpeg, ffprobe] = process.argv.slice(2);
if (![ffmpeg, ffprobe].every(file => typeof file === 'string' && path.isAbsolute(file))) {
  throw new TypeError('Absolute FFmpeg and FFprobe paths are required.');
}
const isolated = createTestUserDataEnvironment(process.cwd());
const run = promisify(execFile);
try {
  const input = path.join(isolated.root, 'input.mp4');
  await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i',
    'testsrc2=size=320x240:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-threads', '1', '-c:a', 'aac', input],
  { windowsHide: true, timeout: 60000 });
  let allowed = true;
  const runtime = createVideoEditRuntime({ ffmpeg, ffprobe, outputRoot: isolated.root,
    videoRoot: path.join(isolated.root, 'videos'), canRead: async () => allowed });
  const source = await runtime.storage.save({ file: input });
  const result = await runtime.edit({ source, edit: {
    start: 1, end: 3, speed: 2, crop: { x: 20, y: 20, width: 240, height: 180 },
    subtitles: [{ start: 0.1, end: 0.8, text: '字幕の合成確認' }]
  } });
  const saved = await runtime.storage.read(result);
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const metadata = await processing.probe(saved.path);
  const cues = inspectVideoSubtitleCues(metadata.streams, await processing.readSubtitlePackets(saved.path));
  assert.equal(cues.status, 'pass'); assert.equal(cues.count, 1);
  assert.match(await processing.readSubtitleText(saved.path), /字幕の合成確認/u);
  assert.ok(metadata.streams.some(stream => stream.codec_type === 'audio'));
  assert.ok(metadata.streams.some(stream => stream.codec_type === 'subtitle' && stream.codec_name === 'mov_text'));
  const video = metadata.streams.find(stream => stream.codec_type === 'video');
  assert.equal(video.width, 240); assert.equal(video.height, 180);
  assert.ok(Math.abs(Number(video.duration) - 1) <= 0.5);
  const joined = await runtime.edit({ source, edit: { ranges: [{ start: 2, end: 3 }, { start: 0, end: 1 }], speed: 2,
    subtitles: [{ start: 0, end: 0.8, text: '結合字幕' }] } });
  const joinedFile = await runtime.storage.read(joined);
  const joinedMetadata = await createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root }).probe(joinedFile.path);
  assert.ok(joinedMetadata.streams.some(stream => stream.codec_type === 'audio'));
  assert.ok(joinedMetadata.streams.some(stream => stream.codec_type === 'subtitle'));
  assert.ok(Math.abs(Number(joinedMetadata.streams.find(stream => stream.codec_type === 'video').duration) - 1) <= 0.5);
  const enhanced = await runtime.edit({ source, edit: { start: 0, end: 1, scale: { width: 400, height: 300 }, fps: 50 } });
  const enhancedFile = await runtime.storage.read(enhanced);
  const enhancedMetadata = await createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root }).probe(enhancedFile.path);
  const enhancedVideo = enhancedMetadata.streams.find(stream => stream.codec_type === 'video');
  assert.equal(enhancedVideo.width, 400); assert.equal(enhancedVideo.height, 300); assert.equal(enhancedVideo.avg_frame_rate, '50/1');
  const png = path.join(isolated.root, 'frame.png'), wav = path.join(isolated.root, 'voice.wav');
  await run(ffmpeg, ['-nostdin', '-n', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x256:rate=25',
    '-frames:v', '1', '-threads', '1', png], { windowsHide: true, timeout: 60000 });
  await run(ffmpeg, ['-nostdin', '-n', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '0.68', '-c:a', 'pcm_s16le', wav], { windowsHide: true, timeout: 60000 });
  const frames = createFfmpegVideoFrames({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const operation = await frames.begin({ width: 320, height: 256, frames: 17 });
  try {
    const image = await readFile(png);
    await frames.attachAudio(operation, await readFile(wav));
    for (let index = 0; index < 17; index++) await frames.add(operation, image);
    const muxed = await frames.finish(operation);
    const audio = muxed.streams.find(stream => stream.codec_type === 'audio');
    assert.ok(audio && Math.abs(Number(audio.duration) - 0.68) < 0.08, 'Audio must cover the video duration.');
  } finally { await frames.release(operation); }
  allowed = false;
  await assert.rejects(runtime.storage.read(result));
  console.log(JSON.stringify({ result: 'pass', width: video.width, height: video.height,
    duration: Number(video.duration), audio: true, lipSyncMux: true, subtitles: true, subtitleCues: cues.count, joined: true, interpolated: true, scaled: true, saved: true, revoked: true }));
} finally { isolated.cleanup(); }
