import { createHash } from 'node:crypto';
import { lstat, mkdtemp, readFile, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createGeneratedImageStorage } from './generated-image-storage.js';
import { createAudioGalleryStorage } from './audio-gallery-storage.js';
import { createGeneratedVideoStorage } from './generated-video-storage.js';
import { createFfmpegMediaProcessing } from './ffmpeg-media-processing.js';

const owner = 'ataraxia-remote-artifact-v1';
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid remote artifact path.');
}

export function createRemoteMediaArtifactStorage({ directory, getVideoTools } = {}) {
  if (!path.isAbsolute(directory ?? '') || typeof getVideoTools !== 'function') throw new TypeError('Remote artifact ports are required.');
  return async function save(artifact, input, { signal } = {}) {
    signal?.throwIfAborted();
    if (!(input instanceof Uint8Array) || input.length !== artifact.bytes || input.length > 64 * 1024 ** 2
        || createHash('sha256').update(input).digest('hex') !== artifact.sha256) throw new Error('Remote artifact integrity failed.');
    const bytes = Buffer.from(input);
    if (artifact.kind === 'image') return createGeneratedImageStorage({ root: path.join(directory, 'generated-images') }).importReference(bytes, { signal });
    if (artifact.kind === 'audio') return createAudioGalleryStorage({ root: path.join(directory, 'audio-gallery'), canRead: () => true })
      .save(bytes, { kind: 'audio', source: 'imported', label: 'Remote media' }, { signal });
    if (artifact.kind !== 'video') throw new TypeError('Invalid remote artifact kind.');
    const { ffmpeg, ffprobe } = await getVideoTools();
    const processing = createFfmpegMediaProcessing({ ffmpeg, ffprobe, outputRoot: directory });
    await regular(directory, true);
    const temporary = await mkdtemp(path.join(directory, 'ataraxia-remote-'));
    const marker = path.join(temporary, '.owner'), file = path.join(temporary, 'input.mp4');
    await writeFile(marker, owner, { flag: 'wx' });
    try {
      await writeFile(file, bytes, { flag: 'wx', signal });
      const metadata = await processing.probe(file, { signal });
      const video = metadata.streams.find(stream => stream.codec_type === 'video');
      const duration = Number(video?.duration ?? metadata.format?.duration);
      if (video?.codec_name !== 'h264' || !Number.isSafeInteger(video.width) || video.width < 2 || video.width > 3840
          || !Number.isSafeInteger(video.height) || video.height < 2 || video.height > 2160
          || !Number.isFinite(duration) || duration <= 0 || duration > 120
          || metadata.streams.some(stream => !['video', 'audio', 'subtitle'].includes(stream.codec_type)
            || (stream.codec_type === 'audio' && stream.codec_name !== 'aac')
            || (stream.codec_type === 'subtitle' && stream.codec_name !== 'mov_text'))) throw new Error('Unsupported remote video.');
      return await createGeneratedVideoStorage({ root: path.join(directory, 'generated-videos'), canRead: () => true })
        .save({ file, metadata }, { signal });
    } finally {
      await regular(temporary, true); await regular(marker);
      if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned remote artifact directory.');
      try { await regular(file); await unlink(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      await unlink(marker); await rmdir(temporary);
    }
  };
}
