import { createHash } from 'node:crypto';
import { readPngMetadata, writePngMetadata } from './png-metadata.js';

const maxBytes = 12 * 1024 * 1024;
const extensions = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const digest = (value) => createHash('sha256').update(value).digest('hex');

function imageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ['png', 'image/png'];
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return ['jpg', 'image/jpeg'];
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(bytes.toString('ascii', 0, 6))) return ['gif', 'image/gif'];
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return ['webp', 'image/webp'];
  throw new TypeError('Unsupported background image.');
}

export function createGuiBackgroundStore({ directory, fileSystem, platform, pathApi, toPng } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)
      || !['resolve', 'join', 'extname', 'basename'].every((name) => typeof pathApi?.[name] === 'function')) {
    throw new TypeError('Background storage requires a platform and path adapter.');
  }
  const folderId = (value) => {
    const resolved = pathApi.resolve(value);
    return digest(platform === 'win32' ? resolved.toLowerCase() : resolved);
  };
  async function readFile(file, limit = maxBytes) {
    const info = await fileSystem.lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > limit) throw new TypeError('Invalid background image file.');
    const bytes = await fileSystem.readFile(file);
    if (bytes.length > limit) throw new TypeError('Background image is too large.');
    return { bytes, type: imageType(bytes) };
  }
  async function manage(file, id, sourceFolder = '', displayName) {
    const { bytes } = await readFile(file);
    let png = bytes;
    try { writePngMetadata(png, {}); }
    catch {
      if (typeof toPng !== 'function') throw new TypeError('A PNG image converter is required.');
      png = await toPng(bytes);
    }
    const name = displayName ?? pathApi.basename(file);
    const metadata = { kind: 'background', id, name };
    const target = pathApi.join(directory, id + '--managed--' + sourceFolder + '.png');
    await fileSystem.mkdir(directory, { recursive: true });
    try { await fileSystem.writeFile(target, writePngMetadata(png, metadata), { flag: 'wx' }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    return { file: target, name };
  }
  async function catalog(folders) {
    const entries = new Map();
    const activeFolders = new Set(folders.map(folderId));
    for (const folder of [directory, ...folders]) {
      let children;
      try { children = await fileSystem.readdir(folder, { withFileTypes: true }); }
      catch (error) { if (['ENOENT', 'EACCES', 'ENOTDIR', 'EPERM'].includes(error.code)) continue; throw error; }
      for (const child of children.sort((a, b) => a.name.localeCompare(b.name))) {
        if (!child.isFile() || !extensions.has(pathApi.extname(child.name).toLowerCase())) continue;
        const file = pathApi.join(folder, child.name);
        if (folder === directory) {
          const managed = /^([a-f0-9]{64})--managed--([a-f0-9]{64}|)\.png$/u.exec(child.name);
          if (managed) {
            if (managed[2] && !activeFolders.has(managed[2])) continue;
            const { bytes } = await readFile(file, 64 * 1024 * 1024);
            const metadata = readPngMetadata(bytes);
            if (metadata?.kind !== 'background' || metadata.id !== managed[1] || typeof metadata.name !== 'string') continue;
            entries.set(managed[1], { file, name: metadata.name });
          } else entries.set(folderId(file), { file, name: child.name.replace(/^[a-f0-9]{64}--/u, '') });
        } else {
          const id = folderId(file);
          if (!entries.has(id)) {
            try { entries.set(id, await manage(file, id, folderId(folder))); }
            catch (error) { if (['ENOENT', 'EACCES', 'EPERM'].includes(error.code) || error instanceof TypeError) continue; throw error; }
          }
        }
        if (entries.size >= 1000) return entries;
      }
    }
    return entries;
  }
  return Object.freeze({
    folderId,
    async migrateLegacy(legacyDirectory) {
      if (pathApi.resolve(legacyDirectory) === pathApi.resolve(directory)) return;
      const marker = pathApi.join(directory, '.legacy-imported');
      try { await fileSystem.lstat(marker); return; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      let entries;
      try { entries = await fileSystem.readdir(legacyDirectory, { withFileTypes: true }); }
      catch (error) { if (error.code === 'ENOENT') return; throw error; }
      for (const entry of entries) {
        if (!entry.isFile() || !extensions.has(pathApi.extname(entry.name).toLowerCase())) continue;
        const file = pathApi.join(legacyDirectory, entry.name);
        try { await manage(file, folderId(file), '', entry.name.replace(/^[a-f0-9]{64}--/u, '')); }
        catch (error) { if (error instanceof TypeError || ['ENOENT', 'EACCES', 'EPERM'].includes(error.code)) continue; throw error; }
      }
      await fileSystem.mkdir(directory, { recursive: true });
      try { await fileSystem.writeFile(marker, '1', { flag: 'wx' }); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    },
    async list(folders) { return [...await catalog(folders)].map(([id, entry]) => ({ id, name: entry.name })); },
    async importFiles(files) {
      const images = await Promise.all(files.map(async (file) => ({ ...await readFile(file), file })));
      for (const { bytes, file } of images) await manage(file, digest(bytes));
    },
    async readImage(id, folders) {
      const entry = (await catalog(folders)).get(id);
      if (!entry) throw new TypeError('Unknown background image.');
      const { bytes, type } = await readFile(entry.file, 64 * 1024 * 1024);
      return `data:${type[1]};base64,${bytes.toString('base64')}`;
    },
  });
}
