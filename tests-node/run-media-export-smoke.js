import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createFfmpegMediaExport } from '../src/platform/ffmpeg-media-export.js';
import { executeFfmpegFile } from '../src/platform/ffmpeg-media-processing.js';
import { createTestUserDataEnvironment } from './test-infrastructure/test-user-data-environment.js';

// 明示指定した既存の実行物で合成素材だけを変換する。
const [ffmpeg, ffprobe] = process.argv.slice(2);
if (![ffmpeg, ffprobe].every(file => typeof file === 'string' && path.isAbsolute(file))) throw new TypeError('Absolute FFmpeg paths required.');
const isolated = createTestUserDataEnvironment(process.cwd());
try {
  const options = { windowsHide: true, timeout: 60000 };
  const image = path.join(isolated.root, 'source.png'), audio = path.join(isolated.root, 'source.wav');
  const video = path.join(isolated.root, 'source.mp4');
  const run = args => executeFfmpegFile(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', ...args], options);
  await run(['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-frames:v', '1', '-threads', '1', image]);
  await run(['-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '1', '-c:a', 'pcm_s16le', audio]);
  await run(['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-i', audio, '-t', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-threads', '1', '-c:a', 'aac', video]);
  const exportMedia = createFfmpegMediaExport({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const imageBytes = await readFile(image), audioBytes = await readFile(audio);
  for (const [kind, format, source, settings] of [
    ...['png', 'jpeg', 'webp'].map(format => ['image', format, { bytes: imageBytes }, { width: 160, height: 120 }]),
    ...['wav', 'mp3', 'flac'].map(format => ['audio', format, { bytes: audioBytes }, { sampleRate: 44100, channels: 1 }]),
    ...['mp4', 'webm'].map(format => ['video', format, { path: video }, { width: 160, height: 120, fps: 30 }])
  ]) {
    const result = await exportMedia(kind, source, { ...settings, format }, path.join(isolated.root, 'result.' + format));
    assert.equal(result, 'result.' + format);
  }
  console.log('Media export smoke passed: PNG, JPEG, WebP, WAV, MP3, FLAC, MP4, WebM.');
} finally { isolated.cleanup(); }
