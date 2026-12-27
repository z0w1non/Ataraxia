import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { lstat, mkdtemp, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const owner = 'ataraxia-ffmpeg-operation-v1';
const formats = Object.freeze({ wav: 'wav', mp3: 'mp3', flac: 'flac', png: 'png_pipe', mp4: 'mov' });
const outputs = Object.freeze({
  wav: ['-vn', '-c:a', 'pcm_s16le'], mp3: ['-vn', '-c:a', 'libmp3lame'],
  flac: ['-vn', '-c:a', 'flac'], png: ['-an', '-frames:v', '1', '-c:v', 'png'],
  mp4: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart']
});
const executeFile = promisify(execFile);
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
      '-show_entries', 'format=duration,format_name:stream=codec_name,codec_type,width,height,sample_rate,channels,duration',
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
  return Object.freeze({ probe, release, async convert(input, format, { signal } = {}) {
    if (!Object.hasOwn(outputs, format)) throw new TypeError('Unsupported output format.');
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
      await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
        '-f', inputType, '-i', input, ...outputs[format], operation.file], options(signal));
      signal?.throwIfAborted();
      const result = await regular(operation.file);
      if (!result.size) throw new Error('Media output is empty.');
      const metadata = await probe(operation.file, { signal });
      return { operation, metadata };
    } catch (error) {
      try { await release(operation); }
      catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Media operation cleanup failed.'); }
      throw error;
    }
  } });
}
