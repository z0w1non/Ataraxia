import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, readdir, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { validateAudioGalleryMetadata } from '../domain/audio-gallery.js';
import { validateMediaCheckpoint } from '../domain/media-checkpoint.js';
import { joinSpeechWaves } from '../domain/speech-plan.js';
import { readSelectedAudioFile } from './selected-audio-files.js';

const owner = 'ataraxia-audio-gallery-v1';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
async function regular(file, directory = false) {
  if (!path.isAbsolute(file) || path.resolve(file) !== file) throw new TypeError('Invalid audio gallery path.');
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked audio gallery path.');
  return info;
}
async function writeNew(file, bytes, signal) {
  const handle = await open(file, 'wx');
  let identity;
  try {
    identity = await handle.stat();
    await handle.writeFile(bytes, { signal });
  } catch (error) {
    await handle.close();
    const current = await lstat(file);
    if (identity?.ino && !current.isSymbolicLink() && current.ino === identity.ino && current.dev === identity.dev) await unlink(file);
    throw error;
  }
  await handle.close();
}

export function createAudioGalleryStorage({ root, canRead, createId = randomUUID, now = () => new Date().toISOString() } = {}) {
  if (typeof root !== 'string' || !path.isAbsolute(root) || ![canRead, createId, now].every(fn => typeof fn === 'function')) {
    throw new TypeError('Audio gallery ports are required.');
  }
  root = path.resolve(root);
  let updates = Promise.resolve();
  async function prepare() {
    await regular(path.dirname(root), true);
    try { await mkdir(root); await writeFile(path.join(root, '.owner'), owner, { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await regular(root, true);
    const marker = path.join(root, '.owner'); await regular(marker);
    if (await readFile(marker, 'utf8') !== owner) throw new Error('Unowned audio gallery.');
  }
  const reference = (id, sha256) => validateMediaCheckpoint('audio', { kind: 'audio', id, sha256 });
  async function manifest(ref) {
    const checked = reference(ref?.id, ref?.sha256);
    if (ref.kind !== 'audio' || !await canRead(checked)) throw new Error('Audio reference is not authorized.');
    await prepare();
    const file = path.join(root, checked.id + '.json'), info = await regular(file);
    if (info.size > 65536) throw new Error('Audio manifest is too large.');
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (data.owner !== owner || data.id !== checked.id || data.sha256 !== checked.sha256
        || data.kind !== 'audio' || data.revoked === true || !Number.isFinite(Date.parse(data.created))) {
      throw new Error('Invalid or revoked audio manifest.');
    }
    return { file, data: { ...checked, created: data.created, favorite: data.favorite === true,
      metadata: validateAudioGalleryMetadata(data.metadata) } };
  }
  async function read(ref, { signal } = {}) {
    signal?.throwIfAborted();
    const record = await manifest(ref);
    const bytes = await readSelectedAudioFile(path.join(root, record.data.id + '.wav'), { signal });
    if (digest(bytes) !== record.data.sha256) throw new Error('Audio integrity failed.');
    if (!await canRead(reference(ref.id, ref.sha256))) throw new Error('Audio reference is not authorized.');
    const parents = [];
    for (const parent of record.data.metadata.parents) {
      try { await manifest(parent); parents.push(parent); } catch { /* 取消済みの参照は公開しない。 */ }
    }
    const settings = { ...record.data.metadata.settings };
    // 混合条件にも参照が含まれるため、取消済みの親を埋め込んだ条件は公開しない。
    if (record.data.metadata.source === 'mix' && typeof settings.tracks === 'string') {
      try {
        const tracks = JSON.parse(settings.tracks);
        if (!Array.isArray(tracks) || tracks.length > 8) throw new Error('Invalid mix tracks.');
        const checked = tracks.map(track => {
          if (!track || typeof track !== 'object' || !Object.hasOwn(track, 'source')) throw new Error('Invalid mix track.');
          const source = track.source === null ? null : parents.find(parent => parent.kind === track.source?.kind
            && parent.id === track.source?.id && parent.sha256 === track.source?.sha256);
          if (source === undefined || !Number.isSafeInteger(track.offsetMs) || track.offsetMs < 0 || track.offsetMs > 600000
              || !Number.isFinite(track.gain) || track.gain < 0 || track.gain > 2
              || (track.loopMs != null && (!Number.isSafeInteger(track.loopMs) || track.loopMs < 1 || track.loopMs > 600000))) {
            throw new Error('Invalid or revoked mix source.');
          }
          return { source, offsetMs: track.offsetMs, gain: track.gain, loopMs: track.loopMs ?? null };
        });
        settings.tracks = JSON.stringify(checked);
      } catch { delete settings.tracks; }
    }
    await manifest(ref);
    return { ...record.data, metadata: { ...record.data.metadata, settings, parents }, bytes };
  }
  function update(ref, patch, options) {
    const operation = updates.then(() => writeUpdate(ref, patch, options));
    updates = operation.catch(() => {});
    return operation;
  }
  async function writeUpdate(ref, patch, { signal } = {}) {
    signal?.throwIfAborted();
    const record = await manifest(ref);
    await read(ref, { signal });
    const temporary = path.join(root, '.update-' + randomUUID() + '.tmp');
    let created = false;
    try {
      await writeNew(temporary, JSON.stringify({ owner, ...record.data, ...patch }), signal); created = true;
      signal?.throwIfAborted();
      if (!await canRead(reference(ref.id, ref.sha256))) throw new Error('Audio reference is not authorized.');
      await rename(temporary, record.file); created = false;
    } finally { if (created) await unlink(temporary); }
  }
  return Object.freeze({
    read,
    async save(bytes, metadata, { signal } = {}) {
      signal?.throwIfAborted();
      if (!(bytes instanceof Uint8Array) || bytes.length > 32 * 1024 ** 2) throw new RangeError('Audio exceeds gallery limit.');
      joinSpeechWaves([{ bytes, pauseMs: 0 }]);
      const details = validateAudioGalleryMetadata(metadata);
      if (Buffer.byteLength(JSON.stringify(details), 'utf8') > 60000) throw new RangeError('Audio metadata exceeds gallery limit.');
      for (const parent of details.parents) await manifest(parent);
      const ref = reference(createId(), digest(bytes));
      await prepare();
      const audio = path.join(root, ref.id + '.wav'), record = path.join(root, ref.id + '.json');
      let audioCreated = false, recordCreated = false;
      try {
        await writeNew(audio, bytes, signal); audioCreated = true;
        signal?.throwIfAborted();
        for (const parent of details.parents) await manifest(parent);
        signal?.throwIfAborted();
        await writeNew(record, JSON.stringify({ owner, ...ref, created: now(), favorite: false, metadata: details }), signal);
        recordCreated = true;
        // 書き込み中の取消も確認し、失効した派生物を残さない。
        for (const parent of details.parents) await manifest(parent);
        signal?.throwIfAborted();
        return ref;
      } catch (error) {
        if (recordCreated) await unlink(record);
        if (audioCreated) await unlink(audio);
        throw error;
      }
    },
    async list({ signal, offset = 0, limit = 100, withNextOffset = false } = {}) {
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100001) {
        throw new TypeError('Invalid audio list page.');
      }
      await prepare();
      const records = [];
      const candidates = [];
      for (const entry of await readdir(root, { withFileTypes: true })) {
        signal?.throwIfAborted();
        if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
        try {
          const file = path.join(root, entry.name), info = await regular(file);
          if (info.size > 65536) continue;
          const data = JSON.parse(await readFile(file, 'utf8'));
          if (data.owner !== owner || data.id + '.json' !== entry.name || data.revoked) continue;
          if (withNextOffset) {
            const ref = reference(data.id, data.sha256);
            if (typeof data.created === 'string' && Number.isFinite(Date.parse(data.created))) candidates.push({ ref, created: data.created });
            continue;
          }
          const { bytes: _bytes, ...record } = await read(reference(data.id, data.sha256), { signal });
          records.push(record);
        } catch (error) { if (signal?.aborted) throw error; }
      }
      if (withNextOffset) {
        candidates.sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || a.ref.id.localeCompare(b.ref.id));
        for (const { ref } of candidates.slice(offset, offset + limit)) {
          signal?.throwIfAborted();
          try {
            const { bytes: _bytes, ...record } = await read(ref, { signal });
            records.push(record);
          } catch (error) { if (signal?.aborted) throw error; }
        }
        return { records, nextOffset: offset + limit < candidates.length ? offset + limit : null };
      }
      records.sort((a, b) => Date.parse(b.created) - Date.parse(a.created) || a.id.localeCompare(b.id));
      const page = records.slice(offset, offset + limit);
      return page;
    },
    async setFavorite(ref, favorite, options) {
      if (typeof favorite !== 'boolean') throw new TypeError('Invalid audio favorite.');
      await update(ref, { favorite }, options);
    },
    async revoke(ref, options) { await update(ref, { revoked: true }, options); }
  });
}
