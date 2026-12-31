import { validateLtxVideoRequest } from '../domain/comfy-video-workflow.js';
import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { trimLipSyncAudio } from '../domain/comfy-lip-sync-workflow.js';
import { composeMediaPrompts } from '../domain/common-media-prompts.js';

// バックエンドの所有と資源管理は withBackend が担当する。
export function createComfyVideoGeneration({ withBackend, stageReference, readImage, readAudio, readVideoFrame, readVideoGuide, frames, save, createId,
  getCommonPrompts = () => ({}), maxConcurrent = 1 } = {}) {
  if (![withBackend, stageReference, readImage, frames?.begin, frames?.add, frames?.finish, frames?.release, save, createId]
    .every(port => typeof port === 'function') || !Number.isSafeInteger(maxConcurrent) || maxConcurrent < 1 || maxConcurrent > 4) {
    throw new TypeError('Video generation ports are required.');
  }
  let active = 0;
  return async function generate(request, { signal, reportStage = async () => {} } = {}) {
    if (active >= maxConcurrent) throw new Error('Video generation is busy.');
    const { transform, lipSync, promptComposition, promptPolicy: _policy, ...settings } =
      composeMediaPrompts(validateLtxVideoRequest(request), getCommonPrompts('video'), 4000);
    const originSession = validateMediaOriginSession(request.originSession);
    const image = request.image == null ? null : validateMediaCheckpoint('reference', request.image);
    const endImage = request.endImage == null ? null : validateMediaCheckpoint('end-reference', request.endImage);
    const continuation = request.continueVideo == null ? null : validateMediaCheckpoint('continuation', request.continueVideo);
    if (settings.wanA14b && (settings.wanA14b.mode === 'i2v') !== Boolean(image)) throw new TypeError('Wan A14B image mode mismatch.');
    if ([image, endImage].some(ref => ref && ref.kind !== 'image')) throw new TypeError('An image reference is required.');
    if (continuation && (continuation.kind !== 'video' || typeof readVideoFrame !== 'function')) throw new TypeError('A video reference is required.');
    if (transform && (typeof readVideoGuide !== 'function' || typeof readVideoFrame !== 'function')) throw new TypeError('Video transformation is unavailable.');
    if (lipSync && (!image || typeof readAudio !== 'function' || typeof frames.attachAudio !== 'function')) throw new TypeError('Lip sync inputs are required.');
    active++;
    const staged = [], guide = [];
    let operation, audioBytes, audioStage;
    try {
      signal?.throwIfAborted();
      for (const ref of [image ?? continuation, endImage]) {
        if (!ref) { staged.push(null); continue; }
        const source = ref.kind === 'video' ? await readVideoFrame(ref, { signal }) : await readImage(ref, { signal });
        if (source.sha256 !== ref.sha256) throw new Error('Video reference changed.');
        staged.push(await stageReference(source.bytes, { signal }));
      }
      if (transform) {
        const source = await readVideoGuide(transform.source, { ...settings, start: transform.start, signal });
        if (source.sha256 !== transform.source.sha256 || source.frames?.length !== settings.frames) throw new Error('Video guide changed.');
        for (const bytes of source.frames) {
          signal?.throwIfAborted();
          guide.push(await stageReference(bytes, { signal }));
        }
      }
      if (lipSync) {
        const audio = await readAudio(lipSync.audio, { signal });
        if (audio.sha256 !== lipSync.audio.sha256) throw new Error('Audio reference changed.');
        audioBytes = trimLipSyncAudio(audio.bytes, settings.frames);
        audioStage = await stageReference(audioBytes, { signal, kind: 'audio' });
      }
      return await withBackend({ ...settings, ...(transform ? { videoGuide: true } : {}), ...(lipSync ? { lipSync: true } : {}) }, async ({ backend, connection, checkpoint, textEncoder, vae, model, loras, wanA14b }) => {
        const prefix = 'ataraxia-' + createId();
        let promptId, finished = false;
        try {
          await reportStage('generating');
          promptId = await backend.submitVideo(connection, settings, { checkpoint, textEncoder, prefix, ...(loras?.length ? { loras } : {}), ...(vae ? { vae } : {}),
            ...(wanA14b ? { wanA14b: { ...wanA14b, prefix, ...(staged[0] ? { referenceName: staged[0].name } : {}) } } : {}),
            ...(staged[0] ? { referenceName: staged[0].name } : {}),
            ...(staged[1] ? { endReferenceName: staged[1].name } : {}),
            ...(transform ? { videoReferenceNames: guide.map(ref => ref.name), guideStrength: transform.strength } : {}),
            ...(lipSync ? { audioName: audioStage.name } : {}) }, { signal, trackProgress: true });
          const references = await backend.waitVideo(connection, promptId, { frames: settings.frames, prefix, signal,
            onProgress: percent => reportStage('generating', percent) });
          finished = true;
          operation = await frames.begin(settings);
          if (lipSync) await frames.attachAudio(operation, audioBytes, { signal });
          for (const reference of references) {
            signal?.throwIfAborted();
            await frames.add(operation, await backend.read(connection, reference, { signal }), { signal });
          }
          await reportStage('saving');
          const metadata = await frames.finish(operation, { signal });
          signal?.throwIfAborted();
          for (const ref of [image, endImage]) {
            if (ref && (await readImage(ref, { signal })).sha256 !== ref.sha256) throw new Error('Video reference changed.');
          }
          if (continuation && (await readVideoFrame(continuation, { signal, verifyOnly: true })).sha256 !== continuation.sha256) throw new Error('Video reference changed.');
          if (transform && (await readVideoFrame(transform.source, { signal, verifyOnly: true })).sha256 !== transform.source.sha256) throw new Error('Video guide changed.');
          if (lipSync && (await readAudio(lipSync.audio, { signal })).sha256 !== lipSync.audio.sha256) throw new Error('Audio reference changed.');
          return save({ file: operation.file, metadata, originSession, ...(continuation || transform ? { parent: continuation ?? transform.source } : {}), generation: {
            modelId: model.id, modelSha256: model.sha256, ...(model.version ? { modelVersion: model.version } : {}),
            encoderSha256: model.encoderSha256, ...(model.vaeSha256 ? { vaeSha256: model.vaeSha256 } : {}), settings,
            ...(promptComposition ? { promptComposition } : {}),
            ...(model.loraSha256 ? { loraSha256: model.loraSha256 } : {}),
            ...(model.lowModelSha256 ? { lowModelSha256: model.lowModelSha256, pairSha256: model.pairSha256 } : {}),
            ...(transform ? { transform: { start: transform.start, strength: transform.strength } } : {}),
            ...(lipSync ? { lipSync } : {}),
            ...(image ? { image } : {}), ...(endImage ? { endImage } : {})
          } }, { signal });
        } catch (error) {
          if (promptId && !finished) {
            try { await backend.cancelOwned(promptId); }
            catch (cleanup) { throw new AggregateError([error, cleanup], 'Video cancellation failed.'); }
          }
          throw error;
        }
      }, { signal, reportStage });
    } finally {
      try { if (operation) await frames.release(operation); }
      finally {
        try {
          const releases = await Promise.allSettled([...staged, ...guide, audioStage].filter(Boolean).map(ref => ref.release()));
          const failures = releases.filter(result => result.status === 'rejected').map(result => result.reason);
          if (failures.length) throw new AggregateError(failures, 'Video reference cleanup failed.');
        } finally { active--; }
      }
    }
  };
}
