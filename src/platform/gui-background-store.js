import { createHash } from 'node:crypto';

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

export function createGuiBackgroundStore({ directory, fileSystem, platform, pathApi }) {
  if (!['win32', 'darwin', 'linux'].includes(platform)
      || !['resolve', 'join', 'extname', 'basename'].every((name) => typeof pathApi?.[name] === 'function')) {
    throw new TypeError('Background storage requires a platform and path adapter.');
  }
  const folderId = (value) => {
    const resolved = pathApi.resolve(value);
    return digest(platform === 'win32' ? resolved.toLowerCase() : resolved);
  };
  async function readFile(file) {
    const info = await fileSystem.lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || info.size > maxBytes) throw new TypeError('Invalid background image file.');
    const bytes = await fileSystem.readFile(file);
    if (bytes.length > maxBytes) throw new TypeError('Background image is too large.');
    return { bytes, type: imageType(bytes) };
  }
  async function catalog(folders) {
    const entries = new Map();
    for (const folder of [directory, ...folders]) {
      let children;
      try { children = await fileSystem.readdir(folder, { withFileTypes: true }); }
      catch (error) { if (['ENOENT', 'EACCES', 'ENOTDIR', 'EPERM'].includes(error.code)) continue; throw error; }
      for (const child of children.sort((a, b) => a.name.localeCompare(b.name))) {
        if (!child.isFile() || !extensions.has(pathApi.extname(child.name).toLowerCase())) continue;
        const file = pathApi.join(folder, child.name);
        const name = folder === directory ? child.name.replace(/^[a-f0-9]{64}--/u, '') : child.name;
        entries.set(folderId(file), { file, name });
        if (entries.size >= 1000) return entries;
      }
    }
    return entries;
  }
  return Object.freeze({
    folderId,
    async list(folders) { return [...await catalog(folders)].map(([id, entry]) => ({ id, name: entry.name })); },
    async importFiles(files) {
      const images = await Promise.all(files.map(async (file) => ({ ...await readFile(file), file })));
      await fileSystem.mkdir(directory, { recursive: true });
      for (const { bytes, type, file } of images) {
        const stem = pathApi.basename(file, pathApi.extname(file)).replace(/[<>:"/\\|?*\u0000-\u001f]/gu, '_').slice(0, 80) || 'image';
        const target = pathApi.join(directory, `${digest(bytes)}--${stem}.${type[0]}`);
        try { await fileSystem.writeFile(target, bytes, { flag: 'wx' }); }
        catch (error) { if (error.code !== 'EEXIST') throw error; }
      }
    },
    async readImage(id, folders) {
      const entry = (await catalog(folders)).get(id);
      if (!entry) throw new TypeError('Unknown background image.');
      const { bytes, type } = await readFile(entry.file);
      return `data:${type[1]};base64,${bytes.toString('base64')}`;
    },
  });
}
