import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, readdir, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateImageEdit, imageLoras, validateImageControl, validateImageDetailer } from '../domain/comfy-image-workflow.js';
import { validateGeneratedPng } from './validate-generated-png.js';
import { birefnetSha256, validateBackgroundRemoval } from '../domain/image-background-removal.js';
import { validateMediaOriginSession } from '../domain/media-checkpoint.js';
import { validateSampling } from '../domain/image-workflow-catalog.js';
import { validatePromptComposition } from '../domain/common-media-prompts.js';
import { writePngGenerationInfo, readPngGenerationInfo } from './png-generation-info.js';

const owner = 'ataraxia-generated-images-v1';
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Invalid generated image path.');
  return info;
}

// 呼出元がファイル選択で明示的に取得した PNG だけを読み取る。
export async function readSelectedReferencePng(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file
      || path.extname(file).toLowerCase() !== '.png') throw new TypeError('Invalid reference file.');
  const before = await regular(file);
  if (before.size < 45 || before.size > 64 * 1024 ** 2) throw new Error('Reference image exceeds limit.');
  const handle = await open(file, 'r');
  try {
    const current = await handle.stat();
    // Windows の lstat は dev を 0 と返す場合がある。識別できる値は引き続き照合する。
    const sameDevice = current.dev === before.dev || (process.platform === 'win32' && (current.dev === 0 || before.dev === 0));
    if (!current.isFile() || !sameDevice || current.ino !== before.ino || current.size !== before.size) {
      throw new Error('Reference file changed.');
    }
    const bytes = Buffer.alloc(current.size);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw new Error('Reference file changed.');
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (after.size !== current.size || after.mtimeMs !== current.mtimeMs) throw new Error('Reference file changed.');
    validateGeneratedPng(bytes);
    return bytes;
  } finally { await handle.close(); }
}

export function createGeneratedImageStorage({ root, createId = randomUUID, now = () => new Date().toISOString() } = {}) {
  if (!path.isAbsolute(root ?? '') || typeof createId !== 'function' || typeof now !== 'function') {
    throw new TypeError('Generated image storage requires an absolute root.');
  }
  root = path.resolve(root);
  async function prepare() {
    await regular(path.dirname(root), true);
    try {
      await mkdir(root);
      await writeFile(path.join(root, '.owner'), owner, { flag: 'wx' });
    } catch (error) { if (error.code !== 'EEXIST') throw error; }
    await regular(root, true);
    const marker = path.join(root, '.owner');
    await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned generated image directory.');
  }
  function location(id, extension) {
    if (!idPattern.test(id)) throw new TypeError('Invalid generated image ID.');
    return path.join(root, id + extension);
  }
  async function favoriteMarker(id) {
    const file = location(id, '.favorite');
    try {
      const info = await regular(file);
      if (info.size > 128 || await readFile(file, 'utf8') !== owner + ':' + id) throw new Error('Invalid favorite marker.');
      return true;
    } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }
  async function revokedMarker(id) {
    const file = location(id, '.revoked');
    try {
      const info = await regular(file);
      if (info.size > 128 || await readFile(file, 'utf8') !== owner + ':' + id) throw new Error('Invalid revocation marker.');
      return true;
    } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }
  let favoriteUpdates = Promise.resolve();
  async function read(id) {
    await regular(root, true);
    await prepare();
    if (await revokedMarker(id)) throw new Error('Image reference is revoked.');
    const metadataFile = location(id, '.json'), imageFile = location(id, '.png');
    const metadataInfo = await regular(metadataFile), imageInfo = await regular(imageFile);
    if (metadataInfo.size > 1024 * 1024 || imageInfo.size > 64 * 1024 ** 2) throw new Error('Generated image exceeds limit.');
    const metadata = JSON.parse(await readFile(metadataFile, 'utf8')), bytes = await readFile(imageFile);
    const image = validateGeneratedPng(bytes);
    if (metadata.owner !== owner || metadata.id !== id || metadata.sha256 !== sha(bytes)
        || metadata.width !== image.width || metadata.height !== image.height) throw new Error('Generated image integrity failed.');
    if (await favoriteMarker(id)) metadata.favorite = true;
    if (metadata.parentId && await revokedMarker(metadata.parentId)) {
      metadata.parentId = null; delete metadata.edit; metadata.sourceReferenceRevoked = true;
    }
    if (metadata.control?.imageId && await revokedMarker(metadata.control.imageId)) {
      delete metadata.control; metadata.sourceReferenceRevoked = true;
    }
    if (await revokedMarker(id)) throw new Error('Image reference is revoked.');
    return { metadata, bytes };
  }
  async function writeRecord(bytes, fields, signal) {
    await prepare();
    const id = createId(), imageFile = location(id, '.png'), metadataFile = location(id, '.json');
    const metadata = { owner, id, created: now(), sha256: sha(bytes), ...fields };
    let imageCreated = false, metadataCreated = false;
    const recheckReferences = async () => {
      signal?.throwIfAborted();
      for (const reference of new Set([fields.parentId, fields.control?.imageId].filter(Boolean))) {
        if (await revokedMarker(reference)) throw new Error('Image reference is revoked.');
      }
    };
    try {
      await recheckReferences();
      await writeFile(imageFile, bytes, { flag: 'wx', mode: 0o600 }); imageCreated = true;
      await recheckReferences();
      await writeFile(metadataFile, JSON.stringify(metadata), { flag: 'wx', mode: 0o600 }); metadataCreated = true;
      await recheckReferences();
      return metadata;
    } catch (error) {
      if (metadataCreated) await unlink(metadataFile);
      if (imageCreated) await unlink(imageFile);
      throw error;
    }
  }
  return Object.freeze({
    read,
    isRevoked: revokedMarker,
    async revoke(id) {
      await read(id);
      const file = location(id, '.revoked');
      await writeFile(file, owner + ':' + id, { flag: 'wx', mode: 0o600 });
      return true;
    },
    setFavorite(id, favorite) {
      if (typeof favorite !== 'boolean') return Promise.reject(new TypeError('Invalid favorite value.'));
      const update = favoriteUpdates.then(async () => {
        await read(id);
        const exists = await favoriteMarker(id), file = location(id, '.favorite');
        if (favorite && !exists) await writeFile(file, owner + ':' + id, { flag: 'wx', mode: 0o600 });
        if (!favorite && exists) await unlink(file);
        return favorite;
      });
      favoriteUpdates = update.catch(() => {});
      return update;
    },
    async importReference(bytes, { signal } = {}) {
      signal?.throwIfAborted();
      const { width, height } = validateGeneratedPng(bytes);
      if (width < 64 || height < 64 || width % 8 || height % 8) throw new TypeError('Invalid reference dimensions.');
      const embedded = readPngGenerationInfo(bytes);
      return writeRecord(bytes, { source: 'imported', width, height, parentId: null,
        ...(embedded ? { embeddedGenerationInfo: embedded } : {}) }, signal);
    },
    async saveUpscale({ bytes, width, height, parentId, upscale }, { signal } = {}) {
      signal?.throwIfAborted();
      const image = validateGeneratedPng(bytes);
      if (!idPattern.test(parentId ?? '') || image.width !== width || image.height !== height
          || !/^[a-z][a-z0-9-]{0,63}$/u.test(upscale?.modelId ?? '')
          || !/^[a-f0-9]{64}$/u.test(upscale?.sha256 ?? '') || ![2, 4].includes(upscale?.scale)) {
        throw new TypeError('Invalid upscaled image.');
      }
      const parent = (await read(parentId)).metadata;
      if (parent.width * upscale.scale !== width || parent.height * upscale.scale !== height) throw new TypeError('Invalid upscale dimensions.');
      return writeRecord(bytes, { source: 'upscaled', width, height, parentId,
        ...(parent.originSession ? { originSession: validateMediaOriginSession(parent.originSession) } : {}),
        upscale: { modelId: upscale.modelId, sha256: upscale.sha256, scale: upscale.scale } }, signal);
    },
    async saveBackgroundRemoved({ bytes, request }, { signal } = {}) {
      signal?.throwIfAborted();
      const input = validateBackgroundRemoval(request), image = validateGeneratedPng(bytes);
      const parent = (await read(input.imageId)).metadata;
      if (image.width !== parent.width || image.height !== parent.height) throw new TypeError('Invalid background removal dimensions.');
      return writeRecord(bytes, { source: 'background_removed', width: image.width, height: image.height,
        ...(parent.originSession ? { originSession: validateMediaOriginSession(parent.originSession) } : {}),
        parentId: input.imageId, backgroundRemoval: input.method === 'birefnet'
          ? { method: 'birefnet', modelSha256: birefnetSha256 } : { color: input.color, tolerance: input.tolerance } }, signal);
    },
    async exportTo(id, destination) {
      if (typeof destination !== 'string' || !path.isAbsolute(destination)
          || path.resolve(destination) !== destination || path.extname(destination).toLowerCase() !== '.png') {
        throw new TypeError('Invalid image export destination.');
      }
      await regular(path.dirname(destination), true);
      const { bytes } = await read(id);
      await writeFile(destination, bytes, { flag: 'wx', mode: 0o600 });
    },
    async list({ signal, offset = 0, limit = 50, withNextOffset = false } = {}) {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100001) {
        throw new TypeError('Invalid image list page.');
      }
      signal?.throwIfAborted();
      try { await regular(root, true); } catch (error) {
        if (error.code === 'ENOENT') return withNextOffset ? { records: [], nextOffset: null } : [];
        throw error;
      }
      await prepare();
      const names = await readdir(root);
      const candidates = [];
      for (const name of names) {
        signal?.throwIfAborted();
        const id = name.endsWith('.json') ? name.slice(0, -5) : '';
        if (idPattern.test(id)) {
          try {
            const file = location(id, '.json'), info = await regular(file);
            if (info.size > 1024 * 1024) continue;
            const metadata = JSON.parse(await readFile(file, 'utf8'));
            if (metadata.owner === owner && metadata.id === id && typeof metadata.created === 'string'
                && Number.isFinite(Date.parse(metadata.created))) candidates.push({ id, created: metadata.created });
          } catch { /* 破損した一覧項目は表示しない。 */ }
        }
      }
      candidates.sort((a, b) => b.created.localeCompare(a.created) || a.id.localeCompare(b.id));
      const selected = withNextOffset ? candidates.slice(offset, offset + limit) : candidates;
      const records = [];
      for (const { id } of selected) {
        signal?.throwIfAborted();
        try { records.push((await read(id)).metadata); }
        catch { /* 破損または取消済みの記録は表示しない。 */ }
      }
      signal?.throwIfAborted();
      if (withNextOffset) return { records, nextOffset: offset + limit < candidates.length ? offset + limit : null };
      return records.sort((a, b) => b.created.localeCompare(a.created));
    },
    async save({ bytes, width, height, modelId, modelSha256, modelVersion, seed, prompt = '', negative = '', promptComposition, steps, cfg, sampling = { sampler: 'euler', scheduler: 'normal' }, parentId = null, edit = null, workflow = null, loras = [], control = null, detailer = null, originSession = null }, { signal } = {}) {
      signal?.throwIfAborted();
      if (promptComposition) promptComposition = validatePromptComposition(promptComposition);
      const image = validateGeneratedPng(bytes);
      if (image.width !== width || image.height !== height || typeof modelId !== 'string'
          || !/^[a-z][a-z0-9-]{0,63}$/u.test(modelId) || !/^[a-f0-9]{64}$/u.test(modelSha256)
          || !Number.isSafeInteger(seed) || seed < 0 || typeof prompt !== 'string' || prompt.length > 16000
          || typeof negative !== 'string' || negative.length > 16000 || !Number.isSafeInteger(steps) || steps < 1 || steps > 100
          || !Number.isFinite(cfg) || cfg < 0 || cfg > 30 || (parentId !== null && !idPattern.test(parentId))) {
        throw new TypeError('Invalid generated image metadata.');
      }
      if (workflow && (typeof workflow.id !== 'string' || !idPattern.test(workflow.id)
          || !Number.isSafeInteger(workflow.version) || workflow.version < 1)) throw new TypeError('Invalid workflow reference.');
      const validatedEdit = validateImageEdit(edit, width, height);
      const validatedLoras = imageLoras({ loras }).map((item, index) => {
          const sha256 = loras?.[index]?.sha256;
          if (!/^[a-f0-9]{64}$/u.test(sha256 ?? '')) throw new TypeError('Invalid LoRA fingerprint.');
          return { ...item, sha256 };
        });
      if (modelVersion !== undefined && (typeof modelVersion !== 'string' || !modelVersion.trim() || modelVersion.length > 160)) {
        throw new TypeError('Invalid image model version.');
      }
      const validatedControl = validateImageControl(control);
      const validatedDetailer = validateImageDetailer(detailer);
      if (validatedDetailer && !/^[a-f0-9]{64}$/u.test(detailer.sha256 ?? '')) throw new TypeError('Invalid detector fingerprint.');
      const origin = validateMediaOriginSession(originSession);
      if (validatedControl && ![control.sha256, control.imageSha256].every(value => /^[a-f0-9]{64}$/u.test(value ?? ''))) {
        throw new TypeError('Invalid control fingerprint.');
      }
      if (validatedEdit && !parentId) throw new TypeError('A reference image is required.');
      const parent = parentId ? (await read(parentId)).metadata : null;
      if (validatedControl) await read(control.imageId);
      signal?.throwIfAborted();
      const checkedSampling = validateSampling(sampling);
      const embedded = { version: 1, application: 'Ataraxia', width, height, modelId, modelSha256,
        ...(modelVersion ? { modelVersion } : {}), seed, prompt, negative, steps, cfg, sampling: checkedSampling,
        loras: validatedLoras, ...(workflow ? { workflow } : {}), ...(validatedEdit ? { edit: validatedEdit } : {}),
        ...(parent ? { referenceSha256: parent.sha256 } : {}),
        ...(validatedControl ? { control: { ...validatedControl, sha256: control.sha256, imageSha256: control.imageSha256 } } : {}),
        ...(validatedDetailer ? { detailer: { ...validatedDetailer, sha256: detailer.sha256 } } : {}) };
      if (embedded.control) delete embedded.control.imageId;
      const output = writePngGenerationInfo(bytes, embedded);
      return writeRecord(output, { width, height, modelId, modelSha256, sampling: checkedSampling, ...(modelVersion ? { modelVersion } : {}), ...(origin ? { originSession: origin } : {}),
        seed, prompt, negative, ...(promptComposition ? { promptComposition } : {}), steps, cfg, parentId, ...(validatedEdit ? { edit: validatedEdit } : {}), ...(workflow ? { workflow } : {}),
        loras: validatedLoras,
        ...(validatedDetailer ? { detailer: { ...validatedDetailer, sha256: detailer.sha256 } } : {}),
        ...(validatedControl ? { control: { ...validatedControl, sha256: control.sha256, imageSha256: control.imageSha256 } } : {}) }, signal);
    }
  });
}
