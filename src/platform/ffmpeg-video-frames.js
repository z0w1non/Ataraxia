import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, mkdtemp, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateGeneratedPng } from './validate-generated-png.js';
import { createFfmpegMediaProcessing } from './ffmpeg-media-processing.js';
import { joinSpeechWaves } from '../domain/speech-plan.js';

const execute = promisify(execFile), owner = 'ataraxia-video-frames-v1';
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid video frame path.');
}

export function createFfmpegVideoFrames({ ffmpeg, ffprobe, outputRoot, run = execute } = {}) {
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot, run });
  const owned = new WeakMap();
  async function release(operation) {
    const state = owned.get(operation);
    if (!state) throw new Error('Unknown video frame operation.');
    await regular(operation.directory, true);
    const marker = path.join(operation.directory, '.owner'); await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned video frames.');
    for (const file of state.files) {
      try { await regular(file); await unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    await unlink(marker); await rmdir(operation.directory); owned.delete(operation);
  }
  return Object.freeze({ release, async begin({ width, height, frames }) {
    if (![width, height].every(n => Number.isSafeInteger(n) && n >= 256 && n <= 768 && n % 32 === 0)
        || !Number.isSafeInteger(frames) || frames < 9 || frames > 97 || frames % 8 !== 1) throw new TypeError('Invalid video frames.');
    await regular(outputRoot, true); await regular(ffmpeg);
    const directory = await mkdtemp(path.join(outputRoot, 'ataraxia-video-frames-'));
    await writeFile(path.join(directory, '.owner'), owner, { flag: 'wx' });
    const operation = Object.freeze({ directory, file: path.join(directory, 'output.mp4') });
    owned.set(operation, { width, height, frames, count: 0, files: [operation.file] });
    return operation;
  }, async add(operation, bytes, { signal } = {}) {
    signal?.throwIfAborted();
    const state = owned.get(operation);
    if (!state || state.count >= state.frames) throw new Error('Invalid frame operation.');
    const image = validateGeneratedPng(bytes);
    if (image.width !== state.width || image.height !== state.height) throw new Error('Invalid frame dimensions.');
    const file = path.join(operation.directory, 'frame-' + String(state.count).padStart(3, '0') + '.png');
    state.files.push(file);
    await writeFile(file, bytes, { flag: 'wx', signal }); state.count++;
  }, async attachAudio(operation, bytes, { signal } = {}) {
    const state = owned.get(operation);
    if (!state || state.audio || !(bytes instanceof Uint8Array) || bytes.length > 32 * 1024 ** 2) throw new Error('Invalid video audio.');
    const wave = joinSpeechWaves([{ bytes, pauseMs: 0 }]);
    const file = path.join(operation.directory, 'audio.wav');
    state.files.push(file);
    await writeFile(file, wave, { flag: 'wx', signal }); state.audio = file;
  }, async finish(operation, { signal } = {}) {
    const state = owned.get(operation);
    if (!state || state.count !== state.frames) throw new Error('Incomplete video frames.');
    await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-framerate', '25',
      '-f', 'image2', '-i', path.join(operation.directory, 'frame-%03d.png'),
      ...(state.audio ? ['-i', state.audio, '-map', '0:v:0', '-map', '1:a:0', '-c:a', 'aac', '-t', String(state.frames / 25)] : []),
      '-frames:v', String(state.frames), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', operation.file],
    { signal, windowsHide: true, timeout: 600000, maxBuffer: 1024 ** 2 });
    const metadata = await processing.probe(operation.file, { signal });
    const video = metadata.streams.find(item => item.codec_type === 'video');
    if (video?.width !== state.width || video.height !== state.height || Number(video.nb_frames) !== state.frames
        || (state.audio && !metadata.streams.some(item => item.codec_type === 'audio'))) {
      throw new Error('Encoded video does not match frames.');
    }
    return metadata;
  } });
}
