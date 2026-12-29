import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, mkdtemp, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { formatVideoSubtitles, validateVideoEdit } from '../domain/video-edit.js';
import { validateGeneratedPng } from './validate-generated-png.js';

const owner = 'ataraxia-ffmpeg-operation-v1';
const formats = Object.freeze({ wav: 'wav', mp3: 'mp3', flac: 'flac', png: 'png_pipe', mp4: 'mov' });
const outputs = Object.freeze({
  wav: ['-vn', '-c:a', 'pcm_s16le'], mp3: ['-vn', '-c:a', 'libmp3lame'],
  flac: ['-vn', '-c:a', 'flac'], png: ['-an', '-frames:v', '1', '-c:v', 'png'],
  mp4: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart']
});
export const executeFfmpegFile = promisify(execFile);
const executeFile = executeFfmpegFile;
export function splitVideoGuideFrames(bytes, { frames, width, height }) {
  if (!Buffer.isBuffer(bytes) || !Number.isSafeInteger(frames) || frames < 9 || frames > 97) throw new TypeError('Invalid video guide.');
  const images = [];
  let start = 0;
  while (start < bytes.length && images.length < frames) {
    let offset = start + 8, end = 0;
    while (offset + 12 <= bytes.length) {
      const size = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
      if (size > 64 * 1024 ** 2 || offset + size + 12 > bytes.length) throw new Error('Invalid video guide frame.');
      offset += size + 12;
      if (type === 'IEND') { end = offset; break; }
    }
    if (!end) throw new Error('Incomplete video guide frame.');
    const frame = bytes.subarray(start, end), info = validateGeneratedPng(frame);
    if (info.width !== width || info.height !== height) throw new Error('Video guide dimensions changed.');
    images.push(frame); start = end;
  }
  if (images.length !== frames || start !== bytes.length) throw new Error('Video guide frame count does not match.');
  return images;
}
async function regular(file, directory = false) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file) throw new TypeError('Invalid media path.');
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked or invalid media path.');
  return info;
}
function inputFormat(file) {
  const extension = path.extname(file).slice(1).toLowerCase();
  if (!Object.hasOwn(formats, extension)) throw new TypeError('Unsupported media format.');
  return formats[extension];
}

// 実行物と出力ルートは構成側が固定する。依頼からコマンドや引数を受け取らない。
export function createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot, run = executeFile } = {}) {
  if (![ffmpeg, ffprobe, outputRoot].every(file => typeof file === 'string' && path.isAbsolute(file))
      || typeof run !== 'function') throw new TypeError('FFmpeg ports are required.');
  const owned = new WeakSet();
  const options = signal => ({ signal, windowsHide: true, timeout: 600000, maxBuffer: 1024 ** 2, encoding: 'utf8' });
  async function probe(file, { signal } = {}) {
    await regular(ffprobe); await regular(file);
    const result = await run(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', inputFormat(file),
      '-show_entries', 'format=duration,format_name:stream=index,codec_name,codec_type,width,height,sample_rate,channels,duration,start_time,avg_frame_rate,nb_frames',
      '-of', 'json', file], options(signal));
    const parsed = JSON.parse(result.stdout);
    if (!Array.isArray(parsed.streams) || !parsed.streams.length) throw new Error('Media has no streams.');
    return parsed;
  }
  async function release(operation) {
    if (!owned.has(operation)) throw new Error('Unknown media operation.');
    const { directory, file } = operation;
    await regular(directory, true);
    const marker = path.join(directory, '.owner');
    await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned media operation.');
    try { await regular(file); await unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await unlink(marker);
    await rmdir(directory);
    owned.delete(operation);
  }
  async function render(input, format, argumentsForOutput, { signal, subtitles, verify = () => {} } = {}) {
    signal?.throwIfAborted();
    await regular(ffmpeg); await regular(outputRoot, true);
    const info = await regular(input);
    if (info.size < 1 || info.size > 2 * 1024 ** 3) throw new RangeError('Media input is too large or empty.');
    const inputType = inputFormat(input);
    const directory = await mkdtemp(path.join(outputRoot, 'ataraxia-ffmpeg-'));
    const marker = path.join(directory, '.owner');
    await writeFile(marker, owner, { flag: 'wx' });
    const operation = Object.freeze({ directory, file: path.join(directory, 'output.' + format) });
    owned.add(operation);
    try {
      const subtitleFile = path.join(directory, 'subtitles.srt');
      let created = false;
      try {
        if (subtitles?.length) {
          await writeFile(subtitleFile, formatVideoSubtitles(subtitles), { flag: 'wx', encoding: 'utf8' });
          created = true;
        }
        await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
          '-f', inputType, '-i', input, ...(created ? ['-protocol_whitelist', 'file,pipe', '-f', 'srt', '-i', subtitleFile] : []),
          ...argumentsForOutput, operation.file], options(signal));
      } finally { if (created) await unlink(subtitleFile); }
      signal?.throwIfAborted();
      const result = await regular(operation.file);
      if (!result.size) throw new Error('Media output is empty.');
      const metadata = await probe(operation.file, { signal });
      verify(metadata);
      return { operation, metadata };
    } catch (error) {
      try { await release(operation); }
      catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Media operation cleanup failed.'); }
      throw error;
    }
  }
  return Object.freeze({ probe, release, async readSubtitleText(input, { signal } = {}) {
    if (path.extname(input).toLowerCase() !== '.mp4') throw new TypeError('Invalid subtitle source.');
    signal?.throwIfAborted();
    await regular(ffmpeg);
    const info = await regular(input);
    if (info.size < 1 || info.size > 2 * 1024 ** 3) throw new RangeError('Media input is too large or empty.');
    const result = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
      '-f', 'mov', '-i', input, '-map', '0:s:0', '-c:s', 'srt', '-f', 'srt', 'pipe:1'],
    { ...options(signal), timeout: 30000, encoding: 'utf8', maxBuffer: 32768 });
    signal?.throwIfAborted();
    if (typeof result.stdout !== 'string' || result.stdout.length > 16000) throw new Error('Invalid subtitle text.');
    return result.stdout;
  }, async readSubtitlePackets(input, { signal } = {}) {
    if (path.extname(input).toLowerCase() !== '.mp4') throw new TypeError('Invalid subtitle source.');
    signal?.throwIfAborted();
    await regular(ffprobe);
    const info = await regular(input);
    if (info.size < 1 || info.size > 2 * 1024 ** 3) throw new RangeError('Media input is too large or empty.');
    const result = await run(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', 'mov',
      '-select_streams', 's', '-show_packets', '-show_entries', 'packet=stream_index,pts_time,duration_time,size',
      '-of', 'json', input], { ...options(signal), timeout: 30000 });
    signal?.throwIfAborted();
    const packets = JSON.parse(result.stdout).packets;
    if (!Array.isArray(packets) || packets.length > 5000) throw new Error('Invalid subtitle packets.');
    return packets;
  }, async readVideoAudioActivity(input, { signal } = {}) {
    if (path.extname(input).toLowerCase() !== '.mp4') throw new TypeError('Invalid video audio source.');
    signal?.throwIfAborted();
    await regular(ffmpeg);
    const info = await regular(input);
    if (info.size < 1 || info.size > 2 * 1024 ** 3) throw new RangeError('Media input is too large or empty.');
    const result = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
      '-f', 'mov', '-i', input, '-map', '0:a:0', '-vn', '-t', '121', '-ac', '1', '-ar', '8000',
      '-f', 's16le', 'pipe:1'], { ...options(signal), timeout: 30000, encoding: 'buffer', maxBuffer: 2000000 });
    signal?.throwIfAborted();
    if (!Buffer.isBuffer(result.stdout) || !result.stdout.length || result.stdout.length % 2
        || result.stdout.length > 8000 * 2 * 121) throw new Error('Invalid video audio sample.');
    return result.stdout;
  }, async readVideoGuide(input, { start, frames, width, height }, { signal } = {}) {
    if (path.extname(input).toLowerCase() !== '.mp4' || !Number.isFinite(start) || start < 0 || start > 86400
        || !Number.isSafeInteger(frames) || frames < 9 || frames > 97 || frames % 8 !== 1
        || ![width, height].every(n => Number.isSafeInteger(n) && n >= 256 && n <= 768 && n % 32 === 0)) {
      throw new TypeError('Invalid video guide settings.');
    }
    signal?.throwIfAborted(); await regular(ffmpeg);
    const info = await regular(input);
    if (info.size < 1 || info.size > 2 * 1024 ** 3) throw new RangeError('Media input is too large or empty.');
    const result = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
      '-f', 'mov', '-ss', String(start), '-i', input, '-an', '-vf', `fps=25,scale=${width}:${height}:flags=lanczos,setsar=1,format=rgb24`,
      '-frames:v', String(frames), '-c:v', 'png', '-threads', '1', '-f', 'image2pipe', 'pipe:1'],
    { ...options(signal), encoding: 'buffer', maxBuffer: 256 * 1024 ** 2 });
    signal?.throwIfAborted();
    return splitVideoGuideFrames(result.stdout, { frames, width, height });
  }, async readMotionSample(input, seconds, { signal } = {}) {
    if (path.extname(input).toLowerCase() !== '.mp4' || !Number.isFinite(seconds) || seconds < 0 || seconds > 86400) {
      throw new TypeError('Invalid video frame position.');
    }
    signal?.throwIfAborted();
    await regular(ffmpeg);
    const info = await regular(input);
    if (info.size < 1 || info.size > 2 * 1024 ** 3) throw new RangeError('Media input is too large or empty.');
    const result = await run(ffmpeg, ['-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
      '-f', 'mov', '-ss', String(seconds), '-i', input, '-an', '-frames:v', '1', '-vf', 'scale=64:64,format=gray',
      '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'], { ...options(signal), encoding: 'buffer', maxBuffer: 8192 });
    if (!Buffer.isBuffer(result.stdout) || result.stdout.length !== 4096) throw new Error('Invalid motion sample.');
    return result.stdout;
  }, async readVideoFrame(input, seconds, { signal } = {}) {
    if (path.extname(input).toLowerCase() !== '.mp4' || !Number.isFinite(seconds) || seconds < 0 || seconds > 86400) {
      throw new TypeError('Invalid video frame position.');
    }
    const result = await render(input, 'png', ['-ss', String(seconds), ...outputs.png], { signal });
    try {
      const info = await regular(result.operation.file);
      if (info.size > 10_485_760) throw new RangeError('Video frame exceeds image input limits.');
      return await readFile(result.operation.file);
    } finally { await release(result.operation); }
  }, async convert(input, format, { signal } = {}) {
    if (!Object.hasOwn(outputs, format)) throw new TypeError('Unsupported output format.');
    return render(input, format, outputs[format], { signal });
  }, async editVideo(input, edit, { signal } = {}) {
    signal?.throwIfAborted();
    const metadata = await probe(input, { signal });
    const video = metadata.streams.find(stream => stream.codec_type === 'video');
    const rate = String(video?.avg_frame_rate ?? '').split('/').map(Number);
    const fps = rate.length === 2 && rate[1] > 0 ? rate[0] / rate[1] : NaN;
    const plan = validateVideoEdit(edit, { width: video?.width, height: video?.height,
      duration: Number(video?.duration ?? metadata.format?.duration), fps });
    if (plan.width % 2 || plan.height % 2) throw new RangeError('Video dimensions must be even.');
    const filters = [`trim=start=${plan.start}:end=${plan.end}`, `setpts=(PTS-STARTPTS)/${plan.speed}`];
    if (plan.crop) filters.push(`crop=${plan.crop.width}:${plan.crop.height}:${plan.crop.x}:${plan.crop.y}`);
    const enhancement = [...(plan.scale ? [`scale=${plan.scale.width}:${plan.scale.height}:flags=lanczos`] : []),
      ...(plan.fps ? [`minterpolate=fps=${plan.fps}:mi_mode=mci`] : [])];
    filters.push(...enhancement);
    const tempoFilters = [];
    let speed = plan.speed;
    while (speed < 0.5) { tempoFilters.push('atempo=0.5'); speed /= 0.5; }
    while (speed > 2) { tempoFilters.push('atempo=2'); speed /= 2; }
    if (speed !== 1) tempoFilters.push(`atempo=${speed}`);
    const audioFilters = [`atrim=start=${plan.start}:end=${plan.end}`, 'asetpts=PTS-STARTPTS', ...tempoFilters];
    // 時刻と寸法を検査した先頭ストリームを、単一区間でも明示的に使用する。
    const subtitleOutput = plan.subtitles?.length ? ['-map', '1:0', '-c:s', 'mov_text'] : [];
    const streamSelection = ['-map', '0:v:0', '-map', '0:a:0?'];
    let processing = ['-vf', filters.join(','), '-af', audioFilters.join(','), ...streamSelection, ...subtitleOutput];
    if (plan.ranges) {
      const audio = metadata.streams.some(stream => stream.codec_type === 'audio');
      const chains = [];
      for (const [index, range] of plan.ranges.entries()) {
        const timing = `start=${range.start}:end=${range.end}`;
        chains.push(`[0:v:0]trim=${timing},setpts=(PTS-STARTPTS)/${plan.speed}${plan.crop ? `,crop=${plan.crop.width}:${plan.crop.height}:${plan.crop.x}:${plan.crop.y}` : ''}[v${index}]`);
        if (audio) chains.push(`[0:a:0]${[`atrim=${timing}`, 'asetpts=PTS-STARTPTS', ...tempoFilters].join(',')}[a${index}]`);
      }
      chains.push(plan.ranges.map((_, index) => `[v${index}]`).join('') + `concat=n=${plan.ranges.length}:v=1:a=0[${enhancement.length ? 'vjoined' : 'vout'}]`);
      if (enhancement.length) chains.push(`[vjoined]${enhancement.join(',')}[vout]`);
      if (audio) chains.push(plan.ranges.map((_, index) => `[a${index}]`).join('') + `concat=n=${plan.ranges.length}:v=0:a=1[aout]`);
      processing = ['-filter_complex', chains.join(';'), '-map', '[vout]', ...(audio ? ['-map', '[aout]'] : []),
        ...(plan.subtitles?.length ? ['-map', '1:0', '-c:s', 'mov_text'] : [])];
    }
    return render(input, 'mp4', [...processing, ...outputs.mp4], { signal, subtitles: plan.subtitles,
      verify(result) {
        const stream = result.streams.find(item => item.codec_type === 'video');
        const duration = Number(stream?.duration ?? result.format?.duration);
        const rate = String(stream?.avg_frame_rate ?? '').split('/').map(Number);
        const actualFps = rate.length === 2 && rate[1] > 0 ? rate[0] / rate[1] : NaN;
        if (stream?.width !== plan.width || stream?.height !== plan.height || !Number.isFinite(duration)
            || Math.abs(duration - plan.duration) > 0.5
            || (plan.fps && (!Number.isFinite(actualFps) || Math.abs(actualFps - plan.fps) > 0.1))
            || (plan.subtitles?.length && !result.streams.some(item => item.codec_type === 'subtitle' && item.codec_name === 'mov_text'))) {
          throw new Error('Edited video metadata does not match.');
        }
      } });
  } });
}
