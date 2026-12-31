import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, open, readFile, readdir, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateMediaCheckpoint, validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { describeVideoRecord } from '../domain/video-edit.js';
import { validateLtxVideoRequest } from '../domain/comfy-video-workflow.js';
import { validatePromptComposition } from '../domain/common-media-prompts.js';

const owner = 'ataraxia-generated-videos-v1';
const maxBytes = 512 * 1024 ** 2;
function validateGeneration(value) {
  if (value == null) return null;
  if (!['ltxv-2b-098-fp8', 'ltx-23-distilled-fp8', 'wan22-ti2v-5b', 'wan22-a14b'].includes(value.modelId)
      || ![value.modelSha256, value.encoderSha256].every(hash => /^[a-f0-9]{64}$/u.test(hash))
      || (['wan22-ti2v-5b', 'wan22-a14b'].includes(value.modelId) && !/^[a-f0-9]{64}$/u.test(value.vaeSha256 ?? ''))
      || (!['wan22-ti2v-5b', 'wan22-a14b'].includes(value.modelId) && value.vaeSha256 != null)
      || (value.modelId === 'wan22-a14b' ? !/^[a-f0-9]{64}$/u.test(value.lowModelSha256 ?? '')
        || !Array.isArray(value.pairSha256) || value.pairSha256.length !== (value.settings?.wanA14b?.pairs?.length ?? -1)
        || value.pairSha256.some(pair => !Array.isArray(pair) || pair.length !== 2 || pair.some(hash => !/^[a-f0-9]{64}$/u.test(hash)))
        : value.lowModelSha256 != null || value.pairSha256 != null)
      || (value.modelVersion !== undefined && (typeof value.modelVersion !== 'string' || !value.modelVersion.trim()
        || value.modelVersion.length > 160))) {
    throw new TypeError('Invalid video generation model.');
  }
  if (value.settings?.transform != null || value.settings?.lipSync != null) throw new TypeError('Invalid stored video settings.');
  const loraCount = value.settings?.loras?.length ?? 0;
  if (loraCount && (!Array.isArray(value.loraSha256) || value.loraSha256.length !== loraCount
      || value.loraSha256.some(hash => typeof hash !== 'string' || !/^[a-f0-9]{64}$/u.test(hash)))
      || !loraCount && value.loraSha256 != null) throw new TypeError('Invalid video LoRA fingerprints.');
  if ((['wan22-ti2v-5b', 'wan22-a14b'].includes(value.modelId) || value.settings?.modelId === 'wan22-a14b')
      && value.modelId !== value.settings?.modelId) throw new TypeError('Invalid stored video model.');
  const image = value.image ? validateMediaCheckpoint('image', value.image) : null;
  const endImage = value.endImage ? validateMediaCheckpoint('end-image', value.endImage) : null;
  if ([image, endImage].some(ref => ref && ref.kind !== 'image')) throw new TypeError('Invalid video generation reference.');
  const transform = value.transform;
  const lipSync = value.lipSync ? { audio: validateMediaCheckpoint('audio', value.lipSync.audio) } : null;
  if ((value.modelId === 'ltx-23-distilled-fp8') !== Boolean(lipSync)
      || (lipSync && (lipSync.audio.kind !== 'audio' || !image || endImage || transform
        || value.settings.steps !== 8 || value.settings.cfg !== 1))) throw new TypeError('Invalid stored lip sync.');
  if (transform != null && (typeof transform !== 'object' || !Number.isFinite(transform.start) || transform.start < 0 || transform.start > 86400
      || !Number.isFinite(transform.strength) || transform.strength < 0.1 || transform.strength > 0.95)) throw new TypeError('Invalid video transformation.');
  return { modelId: value.modelId, modelSha256: value.modelSha256, ...(value.modelVersion ? { modelVersion: value.modelVersion } : {}),
    encoderSha256: value.encoderSha256, ...(value.vaeSha256 ? { vaeSha256: value.vaeSha256 } : {}),
    ...(value.lowModelSha256 ? { lowModelSha256: value.lowModelSha256, pairSha256: value.pairSha256 } : {}),
    ...(loraCount ? { loraSha256: [...value.loraSha256] } : {}),
    settings: validateLtxVideoRequest(value.settings), ...(value.promptComposition ? { promptComposition: validatePromptComposition(value.promptComposition, 4000) } : {}),
    ...(image ? { image } : {}), ...(endImage ? { endImage } : {}),
    ...(transform ? { transform: { start: transform.start, strength: transform.strength } } : {}), ...(lipSync ? { lipSync } : {}) };
}
async function regular(file, directory = false) {
  if (!path.isAbsolute(file) || path.resolve(file) !== file) throw new TypeError('Invalid video path.');
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked or invalid video path.');
  return info;
}
async function fingerprint(file, { signal } = {}) {
  signal?.throwIfAborted();
  const before = await regular(file);
  if (before.size < 12 || before.size > maxBytes) throw new RangeError('Video size is invalid.');
  const handle = await open(file, 'r');
  try {
    const current = await handle.stat();
    const sameDevice = current.dev === before.dev || (process.platform === 'win32' && (!current.dev || !before.dev));
    if (!sameDevice || current.ino !== before.ino || current.size !== before.size) throw new Error('Video changed.');
    const header = Buffer.alloc(12);
    if ((await handle.read(header, 0, 12, 0)).bytesRead !== 12 || header.toString('ascii', 4, 8) !== 'ftyp') {
      throw new TypeError('An MP4 video is required.');
    }
    const hash = createHash('sha256');
    for await (const chunk of handle.createReadStream({ start: 0, autoClose: false })) {
      signal?.throwIfAborted(); hash.update(chunk);
    }
    const after = await handle.stat();
    if (after.size !== current.size || after.mtimeMs !== current.mtimeMs) throw new Error('Video changed.');
    return hash.digest('hex');
  } finally { await handle.close(); }
}

export function createGeneratedVideoStorage({ root, canRead, createId = randomUUID, now = () => new Date().toISOString() } = {}) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || ![canRead, createId, now].every(port => typeof port === 'function')) {
    throw new TypeError('Video storage ports are required.');
  }
  root = path.resolve(root);
  let updates = Promise.resolve();
  function mutate(ref, patch, signal) {
    const operation = updates.then(async () => {
      signal?.throwIfAborted();
      await storage.read(ref, { signal });
      await updateManifest(ref, patch, signal);
    });
    updates = operation.catch(() => {});
    return operation;
  }
  async function prepare() {
    await regular(path.dirname(root), true);
    try { await mkdir(root); await writeFile(path.join(root, '.owner'), owner, { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await regular(root, true);
    const marker = path.join(root, '.owner');
    await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned video directory.');
  }
  function reference(id, sha256) { return validateMediaCheckpoint('video', { kind: 'video', id, sha256 }); }
  async function isRevoked(ref) {
    const checked = reference(ref?.id, ref?.sha256), file = path.join(root, checked.id + '.json');
    const info = await regular(file);
    if (info.size > 65536) throw new Error('Invalid video manifest.');
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.owner !== owner || data.kind !== 'video' || data.id !== checked.id || data.sha256 !== checked.sha256) {
      throw new Error('Video manifest does not match.');
    }
    return data.revoked === true;
  }
  const storage = Object.freeze({
    async list({ signal, includeRecipeSources = false, offset = 0, limit = 50, withNextOffset = false } = {}) {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100001) {
        throw new TypeError('Invalid video list page.');
      }
      signal?.throwIfAborted();
      await prepare();
      const records = [];
      for (const entry of await readdir(root, { withFileTypes: true })) {
        signal?.throwIfAborted();
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        const id = entry.name.slice(0, -5);
        const manifest = path.join(root, entry.name);
        try {
          reference(id, '0'.repeat(64));
          const info = await regular(manifest);
          if (info.size > 65536) continue;
          const data = JSON.parse(await readFile(manifest, 'utf8'));
          if (data.owner !== owner || data.id !== id || data.kind !== 'video' || data.revoked === true
              || typeof data.created !== 'string' || !Number.isFinite(Date.parse(data.created))) continue;
          const parent = data.parent ? validateMediaCheckpoint('parent', data.parent) : null;
          const originSession = validateMediaOriginSession(data.originSession);
          const generation = validateGeneration(data.generation);
          records.push({ ...reference(id, data.sha256), created: data.created, favorite: data.favorite === true, parent,
            ...(originSession ? { originSession } : {}),
            ...(includeRecipeSources && generation ? { recipeSources: {
              ...(generation.image ? { image: generation.image } : {}),
              ...(generation.endImage ? { endImage: generation.endImage } : {}),
              ...(generation.lipSync ? { audio: generation.lipSync.audio } : {}),
              ...(parent ? { video: parent } : {})
            } } : {}),
            ...(generation ? { generation: { modelId: generation.modelId, modelSha256: generation.modelSha256,
            ...(generation.modelVersion ? { modelVersion: generation.modelVersion } : {}),
              encoderSha256: generation.encoderSha256, ...(generation.vaeSha256 ? { vaeSha256: generation.vaeSha256 } : {}), settings: generation.settings,
              ...(generation.promptComposition ? { promptComposition: generation.promptComposition } : {}),
              ...(generation.lipSync ? { lipSync: true } : {}),
              ...(generation.transform ? { transform: generation.transform } : {}) } } : {}),
            ...describeVideoRecord(data) });
        } catch (error) {
          if (signal?.aborted) throw error;
          // 壊れた記録は一覧に出さず、実ファイルは保持する。
        }
      }
      records.sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || a.id.localeCompare(b.id));
      const verified = [];
      for (const record of records.slice(offset, offset + limit)) {
        signal?.throwIfAborted();
        try {
          if (await fingerprint(path.join(root, record.id + '.mp4'), { signal }) === record.sha256) verified.push(record);
        } catch (error) { if (signal?.aborted) throw error; }
      }
      const result = await Promise.all(verified.map(async record => {
        if (record.parent) {
          try { if (await isRevoked(record.parent)) record.parent = null; } catch { record.parent = null; }
        }
        return record;
      }));
      return withNextOffset ? { records: result, nextOffset: offset + limit < records.length ? offset + limit : null } : result;
    },
    async read(ref, { signal } = {}) {
      const requested = reference(ref?.id, ref?.sha256);
      if (ref.kind !== 'video' || !await canRead(requested)) throw new Error('Video reference is not authorized.');
      signal?.throwIfAborted();
      await prepare();
      if (await isRevoked(requested)) throw new Error('Video reference is revoked.');
      const file = path.join(root, requested.id + '.mp4');
      if (await fingerprint(file, { signal }) !== requested.sha256) throw new Error('Video integrity failed.');
      signal?.throwIfAborted();
      if (!await canRead(requested)) throw new Error('Video reference is not authorized.');
      if (await isRevoked(requested)) throw new Error('Video reference is revoked.');
      return { path: file, sha256: requested.sha256 };
    },
    async setFavorite(ref, favorite, { signal } = {}) {
      if (typeof favorite !== 'boolean') throw new TypeError('Invalid video favorite.');
      await mutate(ref, { favorite }, signal);
      return favorite;
    },
    async revoke(ref, { signal } = {}) {
      await mutate(ref, { revoked: true }, signal);
      return true;
    },
    async save({ file, metadata, parent, edit, originSession, generation }, { signal } = {}) {
      signal?.throwIfAborted();
      const parentRef = parent ? reference(parent.id, parent.sha256) : null;
      const generated = validateGeneration(generation);
      if (parent && parent.kind !== 'video') throw new TypeError('Invalid video parent.');
      if (parentRef) {
        if (await isRevoked(parentRef)) throw new Error('Video parent is revoked.');
        await storage.read(parentRef, { signal });
      }
      let origin = validateMediaOriginSession(originSession);
      if (!origin && parentRef) {
        const parentManifest = JSON.parse(await readFile(path.join(root, parentRef.id + '.json'), 'utf8'));
        origin = validateMediaOriginSession(parentManifest.originSession);
      }
      const sha256 = await fingerprint(file);
      const id = createId();
      const ref = reference(id, sha256);
      await prepare();
      const target = path.join(root, id + '.mp4'), manifest = path.join(root, id + '.json');
      let copied = false, written = false;
      const recheckParent = async () => {
        signal?.throwIfAborted();
        if (!parentRef) return;
        if (!await canRead(parentRef)) throw new Error('Video reference is not authorized.');
        if (await isRevoked(parentRef)) throw new Error('Video parent is revoked.');
      };
      try {
        signal?.throwIfAborted();
        await copyFile(file, target, constants.COPYFILE_EXCL); copied = true;
        if (await fingerprint(target) !== sha256) throw new Error('Video copy integrity failed.');
        await recheckParent();
        await writeFile(manifest, JSON.stringify({ owner, ...ref, created: now(), parent: parentRef, edit: edit ?? null,
          ...(generated ? { generation: generated } : {}),
          streams: metadata?.streams ?? [], ...(origin ? { originSession: origin } : {}) }), { flag: 'wx' });
        written = true;
        await recheckParent();
        return ref;
      } catch (error) {
        if (written) await unlink(manifest);
        if (copied) await unlink(target);
        throw error;
      }
    }
  });
  return storage;
  async function updateManifest(ref, patch, signal) {
      const manifest = path.join(root, ref.id + '.json');
      const info = await regular(manifest);
      if (info.size > 65536) throw new Error('Invalid video manifest.');
      const data = JSON.parse(await readFile(manifest, 'utf8'));
      if (data.owner !== owner || data.id !== ref.id || data.kind !== 'video' || data.sha256 !== ref.sha256) {
        throw new Error('Video manifest does not match.');
      }
      const temporary = path.join(root, '.favorite-' + randomUUID() + '.tmp');
      let created = false;
      try {
        await writeFile(temporary, JSON.stringify({ ...data, ...patch }), { flag: 'wx' }); created = true;
        signal?.throwIfAborted();
        if (!await canRead(reference(ref.id, ref.sha256))) throw new Error('Video reference is not authorized.');
        await rename(temporary, manifest); created = false;
      } finally { if (created) await unlink(temporary); }
  }
}
