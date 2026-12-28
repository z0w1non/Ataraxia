import path from 'node:path';
import { createGeneratedImageStorage } from '../platform/generated-image-storage.js';
import { createAudioGalleryStorage } from '../platform/audio-gallery-storage.js';
import { createGeneratedVideoStorage } from '../platform/generated-video-storage.js';
import { createFfmpegMediaComposition } from '../platform/ffmpeg-media-composition.js';
import { createMediaCompositionApplication } from '../application/media-composition.js';

export function createMediaCompositionRuntime({ directory, canRead, ffmpeg, ffprobe, run } = {}) {
  const images = createGeneratedImageStorage({ root: path.join(directory, 'generated-images') });
  const audio = createAudioGalleryStorage({ root: path.join(directory, 'audio-gallery'), canRead });
  const video = createGeneratedVideoStorage({ root: path.join(directory, 'generated-videos'), canRead });
  const storage = { image: images, audio, video };
  const reference = (kind, record) => ({ kind, id: record.id, sha256: record.sha256 });
  const allowed = async ref => {
    if (!await canRead(ref)) throw new Error('Composition source is not authorized.');
  };
  async function readAuthorized(ref, { signal } = {}) {
    await allowed(ref);
    const record = ref.kind === 'image' ? await images.read(ref.id) : await storage[ref.kind].read(ref, { signal });
    await allowed(ref);
    const sha256 = record.metadata?.sha256 ?? record.sha256;
    if (sha256 !== ref.sha256) throw new Error('Composition source changed.');
    return { sha256, ...(record.path ? { path: record.path } : { bytes: record.bytes }) };
  }
  return Object.freeze({ async verifySource(ref, options) { await readAuthorized(ref, options); return true; }, async list({ signal } = {}) {
    const result = [];
    for (const [kind, store] of Object.entries(storage)) {
      signal?.throwIfAborted();
      // 一覧取得は利用者の明示操作で行い、実読取は登録済み参照に限定する。
      const listing = kind === 'audio' ? createAudioGalleryStorage({ root: path.join(directory, 'audio-gallery'), canRead: () => true }) : store;
      for (const record of await listing.list({ signal })) result.push({ ...reference(kind, record),
        label: record.metadata?.label ?? record.created ?? record.id });
    }
    return result;
  }, async render(plan, options) {
    const processing = createFfmpegMediaComposition({ ffmpeg, ffprobe, outputRoot: directory, ...(run ? { run } : {}) });
    const render = createMediaCompositionApplication({ compose: processing.compose, release: processing.release, save: video.save,
      readAuthorized });
    return render(plan, options);
  } });
}
