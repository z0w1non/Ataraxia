import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { availableParallelism, freemem } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { createCpuMediaProcessRunner } from '../src/composition/cpu-media-process-runner.js';
import { createTestUserDataEnvironment } from '../tests-node/test-infrastructure/test-user-data-environment.js';

const [mode, ffmpeg] = process.argv.slice(2);
if (process.platform !== 'win32' || process.argv.length !== 4 || mode !== '--compare-cpu-media'
    || !path.isAbsolute(ffmpeg ?? '')) throw new Error('明示した Windows FFmpeg の絶対パスが必要です。');
if (availableParallelism() < 2) throw new Error('比較には論理 CPU が二つ以上必要です。');
const isolated = createTestUserDataEnvironment(process.cwd()), signal = AbortSignal.timeout(120000);
const run = promisify(execFile);
const options = { signal, windowsHide: true, timeout: 60000 };
const args = ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error'];
const video = path.join(isolated.root, 'source.mp4'), audio = path.join(isolated.root, 'source.wav');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const results = [];
try {
  await run(ffmpeg, [...args, '-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=25', '-t', '2',
    '-c:v', 'libx264', '-threads', '1', '-pix_fmt', 'yuv420p', video], options);
  await run(ffmpeg, [...args, '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '2',
    '-c:a', 'pcm_s16le', audio], options);
  let expected;
  for (const [round, slots] of [1, 2, 2, 1, 1, 2].entries()) {
    const execute = createCpuMediaProcessRunner({ observe: () => ({ freeRam: freemem(), cpuSlots: slots, gpus: [] }) });
    const files = [path.join(isolated.root, 'video-' + round + '.mp4'), path.join(isolated.root, 'audio-' + round + '.wav')];
    const jobs = [
      [...args, '-stream_loop', '4', '-i', video, '-t', '10', '-vf', 'scale=640:480',
        '-c:v', 'libx264', '-preset', 'medium', '-threads', '1', '-an', files[0]],
      [...args, '-stream_loop', '14', '-i', audio, '-t', '30', '-ar', '24000', '-c:a', 'pcm_s16le', files[1]]
    ];
    const start = performance.now();
    const completed = await Promise.allSettled(jobs.map(job => execute(ffmpeg, job, options)));
    const failures = completed.filter(item => item.status === 'rejected').map(item => item.reason);
    if (failures.length) throw new AggregateError(failures, 'CPU変換に失敗しました。');
    const elapsed = Math.round(performance.now() - start);
    const hashes = await Promise.all(files.map(async file => digest(await readFile(file))));
    if (expected && hashes.some((hash, index) => hash !== expected[index])) throw new Error('変換結果の指紋が一致しません。');
    expected ??= hashes;
    results.push({ round: round + 1, slots, elapsed_ms: elapsed });
  }
  console.log(JSON.stringify({ result: 'pass', results, output_sha256: expected,
    scope: 'synthetic-video-10s-and-audio-30s' }));
} finally { isolated.cleanup(); }
