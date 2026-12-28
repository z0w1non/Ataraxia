import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { promisify } from 'node:util';
import { createFfmpegMediaProcessing } from '../src/platform/ffmpeg-media-processing.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';

// 指定されたローカル実行物で合成動画のフレーム抽出を確認する。
const [ffmpeg, ffprobe, ...extra] = process.argv.slice(2);
if (extra.length || ![ffmpeg, ffprobe].every(file => typeof file === 'string' && path.isAbsolute(file))) {
  throw new TypeError('Absolute FFmpeg and FFprobe paths are required.');
}
const isolated = createTestUserDataEnvironment(process.cwd());
try {
  const file = path.join(isolated.root, 'synthetic.mp4');
  await promisify(execFile)(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
    '-i', 'testsrc2=size=320x256:rate=25:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', file],
  { windowsHide: true, timeout: 60000 });
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: isolated.root });
  const frames = await processing.readVideoGuide(file, { start: 0.2, frames: 17, width: 320, height: 256 });
  const hashes = frames.map(frame => createHash('sha256').update(frame).digest('hex'));
  if (new Set(hashes).size < 2) throw new Error('Synthetic guide has no observed frame changes.');
  process.stdout.write(JSON.stringify({ status: 'pass', frames: frames.length, width: 320, height: 256,
    distinctFrames: new Set(hashes).size, start: 0.2, cleanup: 'owned fixture removed' }) + '\n');
} finally { isolated.cleanup(); }
