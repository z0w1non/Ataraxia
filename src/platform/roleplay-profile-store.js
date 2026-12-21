import { validateRoleplayProfile } from '../domain/roleplay.js';
import { readPngMetadata, writePngMetadata } from './png-metadata.js';

const emptyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

export function createRoleplayProfileStore({ directory, fileSystem, pathApi, createId }) {
  const folder = (kind) => {
    if (!['persona', 'character'].includes(kind)) throw new TypeError('Invalid profile kind.');
    return pathApi.join(directory, kind === 'persona' ? 'personas' : 'characters');
  };
  const filename = (kind, id) => {
    validateRoleplayProfile({ id, kind, name: 'x', description: '', has_icon: false });
    return pathApi.join(folder(kind), id + '.png');
  };
  async function read(kind, id) {
    const file = filename(kind, id);
    const stat = await fileSystem.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024 * 1024) throw new TypeError('Invalid profile file.');
    const bytes = await fileSystem.readFile(file);
    const profile = validateRoleplayProfile(readPngMetadata(bytes));
    if (profile.kind !== kind || profile.id !== id) throw new TypeError('Invalid profile identity.');
    return { profile, bytes };
  }
  async function list() {
    const result = [];
    for (const kind of ['persona', 'character']) {
      let entries;
      try { entries = await fileSystem.readdir(folder(kind), { withFileTypes: true }); }
      catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.png') || entry.name.endsWith('.source.png')) continue;
        const id = entry.name.slice(0, -4);
        try { result.push((await read(kind, id)).profile); }
        catch (error) { if (!(error instanceof TypeError) && !['ENOENT', 'EPERM', 'EACCES'].includes(error.code)) throw error; }
      }
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
  }
  return Object.freeze({
    list,
    async save({ id, kind, name, description, iconPng, sourcePng } = {}) {
      if (iconPng && (iconPng.length < 24 || iconPng.readUInt32BE(16) !== iconPng.readUInt32BE(20)
          || iconPng.readUInt32BE(16) > 512 || iconPng.readUInt32BE(16) < 1)) throw new TypeError('Icon must be square.');
      const existing = id ? await read(kind, id) : null;
      const profile = validateRoleplayProfile({ id: id || createId(), kind, name, description,
        has_icon: iconPng === null ? false : iconPng !== undefined ? true : existing?.profile.has_icon ?? false });
      const image = iconPng === null ? emptyPng : iconPng ?? existing?.bytes ?? emptyPng;
      const bytes = writePngMetadata(image, profile, kind === 'character' ? {
        characterCard: { name: profile.name, description: profile.description, spec: 'chara_card_v2', spec_version: '2.0',
          data: { name: profile.name, description: profile.description } },
      } : {});
      await fileSystem.mkdir(folder(kind), { recursive: true });
      const target = filename(kind, profile.id);
      const source = target + '.source.png';
      if (sourcePng) {
        const validated = writePngMetadata(sourcePng, profile);
        const temporarySource = source + '.' + createId() + '.tmp';
        await fileSystem.writeFile(temporarySource, validated, { flag: 'wx' });
        try { await fileSystem.rename(temporarySource, source); }
        finally { await fileSystem.unlink(temporarySource).catch((error) => { if (error.code !== 'ENOENT') throw error; }); }
      }
      if (!existing) await fileSystem.writeFile(target, bytes, { flag: 'wx' });
      else {
        const temporary = target + '.' + createId() + '.tmp';
        await fileSystem.writeFile(temporary, bytes, { flag: 'wx' });
        try { await fileSystem.rename(temporary, target); }
        finally { await fileSystem.unlink(temporary).catch((error) => { if (error.code !== 'ENOENT') throw error; }); }
      }
      if (iconPng !== undefined && !sourcePng) await fileSystem.unlink(source).catch((error) => { if (error.code !== 'ENOENT') throw error; });
      return profile;
    },
    async remove(kind, id) {
      await read(kind, id);
      const target = filename(kind, id);
      await fileSystem.unlink(target);
      await fileSystem.unlink(target + '.source.png').catch((error) => { if (error.code !== 'ENOENT') throw error; });
    },
    async icon(kind, id) {
      const { profile, bytes } = await read(kind, id);
      return profile.has_icon ? 'data:image/png;base64,' + bytes.toString('base64') : '';
    },
    async iconSource(kind, id) {
      const { profile, bytes } = await read(kind, id);
      if (!profile.has_icon) return '';
      const source = filename(kind, id) + '.source.png';
      let original;
      try {
        const stat = await fileSystem.lstat(source);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024 * 1024) throw new TypeError('Invalid icon source.');
        original = await fileSystem.readFile(source);
      } catch (error) { if (error.code !== 'ENOENT') throw error; original = bytes; }
      return 'data:image/png;base64,' + original.toString('base64');
    },
  });
}
