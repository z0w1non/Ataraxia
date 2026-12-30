import { constants } from 'node:fs';
import { copyFile, lstat, mkdtemp, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { mediaExportArguments, validateMediaExportSettings } from '../domain/media-export-settings.js';
import { executeFfmpegFile } from './ffmpeg-media-processing.js';

const owner = 'ataraxia-media-export-v1';
async function regular(file, directory = false) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file) throw new TypeError('Invalid export path.');
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked export path.');
  return info;
}

export function createFfmpegMediaExport({ ffmpeg, ffprobe, outputRoot, run = executeFfmpegFile } = {}) {
  return async (kind, source, value, destination, { signal, authorize = async () => {} } = {}) => {
    const settings = validateMediaExportSettings(kind, value);
    const format = settings.format;
    if (typeof destination !== 'string' || !path.isAbsolute(destination)
        || path.extname(destination).toLowerCase() !== '.' + format) throw new TypeError('Invalid export destination.');
    signal?.throwIfAborted();
    await regular(ffmpeg); await regular(ffprobe); await regular(outputRoot, true);
    const directory = await mkdtemp(path.join(outputRoot, 'ataraxia-export-'));
    const marker = path.join(directory, '.owner');
    await writeFile(marker, owner, { flag: 'wx' });
    const extension = kind === 'image' ? 'png' : kind === 'video' ? 'mp4' : 'wav';
    const input = path.join(directory, 'input.' + extension), output = path.join(directory, 'output.' + format);
    let createdInput = false;
    const options = { signal, windowsHide: true, timeout: 600000, maxBuffer: 1024 ** 2, encoding: 'utf8' };
    try {
      if (kind === 'video') {
        await regular(source.path);
        if (path.extname(source.path).toLowerCase() !== '.mp4') throw new TypeError('Invalid video source.');
      } else {
        if (!(source.bytes instanceof Uint8Array) || source.bytes.length < 12 || source.bytes.length > 128 * 1024 ** 2) {
          throw new TypeError('Invalid export source.');
        }
        createdInput = true;
        await writeFile(input, source.bytes, { flag: 'wx', signal });
      }
      await authorize();
      await run(ffmpeg, ['-nostdin', '-n', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe',
        '-f', kind === 'video' ? 'mov' : kind === 'image' ? 'png_pipe' : 'wav', '-i',
        kind === 'video' ? source.path : input, ...mediaExportArguments(kind, settings), output], options);
      const info = await regular(output);
      if (!info.size) throw new Error('Empty export.');
      const probe = await run(ffprobe, ['-v', 'error', '-protocol_whitelist', 'file,pipe', '-show_streams', '-of', 'json', output], options);
      const streams = JSON.parse(probe.stdout).streams;
      const stream = streams?.find(item => item.codec_type === (['image', 'video'].includes(kind) ? 'video' : 'audio'));
      const codec = { png: 'png', jpeg: 'mjpeg', webp: 'webp', mp4: 'h264', webm: 'vp9',
        wav: 'pcm_s' + settings.bitDepth + 'le', mp3: 'mp3', flac: 'flac' }[format];
      const rate = String(stream?.avg_frame_rate ?? '').split('/').map(Number);
      if (!stream || stream.codec_name !== codec
          || (kind === 'video' && (rate.length !== 2 || !rate[1] || Math.abs(rate[0] / rate[1] - settings.fps) > 0.01))
          || (settings.width && ['image', 'video'].includes(kind)
          && (stream.width !== settings.width || stream.height !== settings.height))
          || (['audio', 'music'].includes(kind) && (Number(stream.sample_rate) !== settings.sampleRate
            || stream.channels !== settings.channels))) throw new Error('Export properties do not match.');
      signal?.throwIfAborted(); await authorize(); signal?.throwIfAborted();
      // 保存先の既存ファイルは上書きしない。
      await copyFile(output, destination, constants.COPYFILE_EXCL);
      return path.basename(destination);
    } finally {
      await regular(directory, true); await regular(marker);
      if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned export directory.');
      for (const file of [...(createdInput ? [input] : []), output]) {
        try { await regular(file); await unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      await unlink(marker); await rmdir(directory);
    }
  };
}
