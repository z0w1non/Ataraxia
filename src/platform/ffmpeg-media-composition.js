import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, mkdtemp, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateMediaComposition } from '../domain/media-composition.js';
import { formatVideoSubtitles } from '../domain/video-edit.js';
import { createFfmpegMediaProcessing } from './ffmpeg-media-processing.js';

const execute = promisify(execFile);
const owner = 'ataraxia-media-composition-v1';
function mediaDuration(stream, metadata) {
  for (const value of [stream?.duration, metadata?.format?.duration]) {
    if ((typeof value === 'string' && value.trim() !== '') || typeof value === 'number') {
      const seconds = Number(value);
      if (Number.isFinite(seconds) && seconds > 0) return seconds;
    }
  }
  return null;
}
async function regular(file, directory = false) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file) throw new TypeError('Invalid composition path.');
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked composition path.');
  return info;
}

export function createFfmpegMediaComposition({ ffmpeg, ffprobe, outputRoot, run = execute } = {}) {
  const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot, run });
  const owned = new WeakMap();
  async function release(operation) {
    const files = owned.get(operation);
    if (!files) throw new Error('Unknown composition operation.');
    await regular(operation.directory, true);
    const marker = path.join(operation.directory, '.owner');
    await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned composition.');
    for (const file of files) {
      try { await regular(file); await unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    await unlink(marker); await rmdir(operation.directory); owned.delete(operation);
  }
  return Object.freeze({ release, async compose(settings, inputs, { signal } = {}) {
    const plan = validateMediaComposition(settings);
    if (!Array.isArray(inputs) || inputs.length !== plan.scenes.length + plan.audio.length) throw new TypeError('Invalid composition inputs.');
    signal?.throwIfAborted(); await regular(ffmpeg); await regular(outputRoot, true);
    const directory = await mkdtemp(path.join(outputRoot, 'ataraxia-composition-'));
    await writeFile(path.join(directory, '.owner'), owner, { flag: 'wx' });
    const operation = Object.freeze({ directory, file: path.join(directory, 'output.mp4') });
    const files = [operation.file]; owned.set(operation, files);
    try {
      const args = ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error'];
      for (const [index, input] of inputs.entries()) {
        signal?.throwIfAborted();
        const source = index < plan.scenes.length ? plan.scenes[index].source : plan.audio[index - plan.scenes.length].source;
        if (input.sha256 !== source.sha256) throw new Error('Composition input fingerprint mismatch.');
        let file;
        if (source.kind === 'video') {
          file = input.path;
          await regular(file);
          if (path.extname(file).toLowerCase() !== '.mp4') throw new TypeError('MP4 input required.');
          const metadata = await processing.probe(file, { signal });
          const stream = metadata.streams.find(item => item.codec_type === 'video'), scene = plan.scenes[index];
          const duration = mediaDuration(stream, metadata);
          if (!stream || duration === null || duration + 0.04 < scene.start + scene.duration) {
            throw new RangeError('Scene exceeds video duration.');
          }
        } else {
          const extension = source.kind === 'image' ? 'png' : 'wav';
          const limit = source.kind === 'image' ? 64 * 1024 ** 2 : 32 * 1024 ** 2;
          if (!(input.bytes instanceof Uint8Array) || input.bytes.length < 12 || input.bytes.length > limit) throw new TypeError('Invalid composition bytes.');
          file = path.join(directory, 'input-' + index + '.' + extension); files.push(file);
          await writeFile(file, input.bytes, { flag: 'wx' });
        }
        args.push('-protocol_whitelist', 'file,pipe', ...(source.kind === 'image' ? ['-f', 'image2', '-loop', '1', '-framerate', '25']
          : ['-f', source.kind === 'video' ? 'mov' : 'wav']), '-i', file);
      }
      const filters = plan.scenes.map((scene, index) =>
        `[${index}:v:0]trim=start=${scene.start}:duration=${scene.duration},setpts=PTS-STARTPTS,fps=25,scale=${plan.width}:${plan.height}:force_original_aspect_ratio=decrease,pad=${plan.width}:${plan.height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p[v${index}]`);
      filters.push(plan.scenes.map((_, index) => `[v${index}]`).join('') + `concat=n=${plan.scenes.length}:v=1:a=0[vout]`);
      for (const [index, track] of plan.audio.entries()) {
        filters.push(`[${plan.scenes.length + index}:a:0]asetpts=PTS-STARTPTS,volume=${track.gain},adelay=${Math.round(track.start * 1000)}:all=1[a${index}]`);
      }
      if (plan.audio.length) filters.push(plan.audio.map((_, index) => `[a${index}]`).join('')
        + `amix=inputs=${plan.audio.length}:normalize=0,alimiter=limit=0.85:level=0:latency=1,apad,atrim=duration=${plan.duration}[aout]`);
      if (plan.subtitles.length) {
        const file = path.join(directory, 'subtitles.srt'); files.push(file);
        await writeFile(file, formatVideoSubtitles(plan.subtitles), { flag: 'wx' });
        args.push('-protocol_whitelist', 'file,pipe', '-f', 'srt', '-i', file);
      }
      args.push('-filter_complex', filters.join(';'), '-map', '[vout]', ...(plan.audio.length ? ['-map', '[aout]'] : []),
        ...(plan.subtitles.length ? ['-map', String(inputs.length) + ':0', '-c:s', 'mov_text'] : []),
        '-t', String(plan.duration), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', operation.file);
      await run(ffmpeg, args, { signal, windowsHide: true, timeout: 600000, maxBuffer: 1024 ** 2 });
      signal?.throwIfAborted(); await regular(operation.file);
      const metadata = await processing.probe(operation.file, { signal });
      const video = metadata.streams.find(stream => stream.codec_type === 'video');
      const duration = mediaDuration(video, metadata);
      if (video?.width !== plan.width || video?.height !== plan.height
          || duration === null || Math.abs(duration - plan.duration) > 0.12
          || (plan.audio.length && !metadata.streams.some(stream => stream.codec_type === 'audio'))
          || (plan.subtitles.length && !metadata.streams.some(stream => stream.codec_type === 'subtitle'))) {
        throw new Error('Composition output does not match.');
      }
      return { operation, metadata };
    } catch (error) {
      try { await release(operation); } catch (cleanup) { throw new AggregateError([error, cleanup], 'Composition cleanup failed.'); }
      throw error;
    }
  } });
}
