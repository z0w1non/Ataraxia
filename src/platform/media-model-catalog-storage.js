import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import path from 'node:path';
import lockfile from 'proper-lockfile';
import { validateMediaModel } from '../domain/media-model-catalog.js';

const owner = 'ataraxia-media-catalog-v1';
const absent = error => error?.code === 'ENOENT';
async function realFile(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked or invalid catalog path.');
  return info;
}
async function digest(file) {
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(file)) { bytes += chunk.length; hash.update(chunk); }
  return { bytes, sha256: hash.digest('hex') };
}

export function createMediaModelCatalogStore({ directory } = {}) {
  if (!path.isAbsolute(directory ?? '')) throw new TypeError('An absolute catalog directory is required.');
  directory = path.resolve(directory);
  const file = path.join(directory, 'media-model-catalog.json');
  async function read() {
    await realFile(directory, true);
    let info;
    try { info = await realFile(file); } catch (error) { if (absent(error)) return { revision: 0, models: [] }; throw error; }
    if (info.size > 8 * 1024 ** 2) throw new Error('Catalog is too large.');
    const value = JSON.parse(await readFile(file, 'utf8'));
    if (value.owner !== owner || !Number.isSafeInteger(value.revision) || value.revision < 1 || !Array.isArray(value.models)) {
      throw new Error('Invalid catalog.');
    }
    return { revision: value.revision, models: value.models.map(validateMediaModel) };
  }
  return Object.freeze({ read, async save(models, revision) {
    const validated = models.map(validateMediaModel);
    if (new Set(validated.map(model => model.id)).size !== validated.length) throw new Error('Duplicate catalog IDs.');
    await realFile(directory, true);
    const release = await lockfile.lock(directory, { realpath: true, retries: 0,
      lockfilePath: path.join(directory, '.media-model-catalog-lock') });
    const temporary = path.join(directory, '.media-catalog-' + randomUUID() + '.tmp');
    let created = false;
    try {
      const current = await read();
      if (current.revision !== revision) throw Object.assign(new Error('Catalog revision changed.'), { code: 'CATALOG_CONFLICT' });
      const content = JSON.stringify({ owner, revision: revision + 1, models: validated });
      if (Buffer.byteLength(content) > 8 * 1024 ** 2) throw new Error('Catalog is too large.');
      await writeFile(temporary, content, { flag: 'wx', mode: 0o600 }); created = true;
      await rename(temporary, file); created = false;
    } finally {
      try { if (created) await unlink(temporary); } finally { await release(); }
    }
  } });
}

// 管理ルート直下で作成したファイルだけに所有マーカーを付ける。
export function createMediaModelFileStorage({ managedDirectory, managedDirectories = [] } = {}) {
  // 同じファイルの再選択では指紋を再利用し、変更時は必ず読み直す。
  const verified = new Map();
  const stamp = info => [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':');
  if (!Array.isArray(managedDirectories) || managedDirectories.length > 31) throw new TypeError('Invalid managed directories.');
  const suppliedRoots = [managedDirectory, ...managedDirectories];
  if (suppliedRoots.some(root => typeof root !== 'string' || !path.isAbsolute(root))) throw new TypeError('Invalid managed directory.');
  const roots = suppliedRoots.map(root => path.resolve(root));
  if (new Set(roots.map(root => process.platform === 'win32' ? root.toLowerCase() : root)).size !== roots.length) {
    throw new TypeError('Distinct managed directories are required.');
  }
  const marker = file => path.join(path.dirname(file), '.' + path.basename(file) + '.ataraxia-owner.json');
  async function ensureParent(directory) {
    try { await realFile(directory, true); return; }
    catch (error) { if (!absent(error)) throw error; }
    const parent = path.dirname(directory);
    if (parent === directory) throw new Error('Invalid model directory.');
    await ensureParent(parent);
    try { await mkdir(directory); } catch (error) { if (error.code !== 'EEXIST') throw error; }
    await realFile(directory, true);
  }
  async function managedRoot(managedDirectory, create = false) {
    if (create) {
      await ensureParent(path.dirname(managedDirectory));
      try {
        await mkdir(managedDirectory);
        await writeFile(path.join(managedDirectory, '.owner'), owner, { flag: 'wx' });
      } catch (error) { if (!absent(error) && error.code !== 'EEXIST') throw error; }
    }
    await realFile(managedDirectory, true);
    await realFile(path.join(managedDirectory, '.owner'));
    if (await readFile(path.join(managedDirectory, '.owner'), 'utf8') !== owner) throw new Error('Unowned model directory.');
  }
  function direct(file) {
    return typeof file === 'string' && path.isAbsolute(file) && path.resolve(file) === file
      && roots.includes(path.dirname(file)) && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,180}$/u.test(path.basename(file));
  }
  async function isOwned(file, observed) {
    if (!direct(file)) return false;
    try {
      await managedRoot(path.dirname(file)); await realFile(marker(file));
      const record = JSON.parse(await readFile(marker(file), 'utf8'));
      return record.owner === owner && record.file === path.basename(file) && record.sha256 === observed.sha256
        && record.bytes === observed.bytes;
    } catch (error) { if (absent(error)) return false; throw error; }
  }
  async function inspect(ref) {
    if (typeof ref !== 'string' || !path.isAbsolute(ref) || path.resolve(ref) !== ref) throw new TypeError('Invalid model reference.');
    try {
      const before = await realFile(ref), identity = stamp(before);
      let entry = verified.get(ref);
      if (entry?.identity !== identity) {
        const result = (async () => {
          const observed = await digest(ref);
          if (stamp(await realFile(ref)) !== identity || observed.bytes !== before.size) {
            throw new Error('Model changed during verification.');
          }
          return observed;
        })();
        entry = { identity, result };
        if (verified.size >= 64) verified.delete(verified.keys().next().value);
        verified.set(ref, entry);
      }
      let observed;
      try { observed = await entry.result; }
      catch (error) { if (verified.get(ref) === entry) verified.delete(ref); throw error; }
      return { ...observed, ref, owned: await isOwned(ref, observed) };
    } catch (error) { if (absent(error)) return null; throw error; }
  }
  return Object.freeze({ inspect, async copyVerified(ref, destination, expected) {
    if (!direct(destination) || ref === destination) throw new TypeError('Invalid managed destination.');
    await managedRoot(path.dirname(destination), true); await realFile(ref);
    let created = false, marked = false, bytes = 0;
    const hash = createHash('sha256');
    const verify = new Transform({ transform(chunk, _encoding, callback) {
      bytes += chunk.length;
      if (bytes > expected.bytes) { callback(new Error('Model size exceeds expected size.')); return; }
      hash.update(chunk); callback(null, chunk);
    } });
    try {
      const output = createWriteStream(destination, { flags: 'wx', mode: 0o600 });
      output.once('open', () => { created = true; });
      await pipeline(createReadStream(ref), verify, output);
      const sha256 = hash.digest('hex');
      if (bytes !== expected.bytes || sha256 !== expected.sha256) throw new Error('Model integrity failed.');
      await writeFile(marker(destination), JSON.stringify({ owner, file: path.basename(destination), bytes, sha256 }), { flag: 'wx' });
      marked = true;
      return { ref: destination, owned: true };
    } catch (error) {
      if (marked) await unlink(marker(destination));
      if (created) await unlink(destination);
      throw error;
    }
  }, async removeOwned(ref) {
    const observed = await inspect(ref);
    if (!observed?.owned) throw new Error('Model ownership or integrity could not be verified.');
    await unlink(ref);
    await unlink(marker(ref));
  } });
}
