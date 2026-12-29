import { validateRoleplayProfile } from '../domain/roleplay.js';
import { readPngMetadata, writePngMetadata } from './png-metadata.js';

const emptyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

export function createRoleplayProfileStore({ directory, fileSystem, writeBytesAtomically, pathApi, createId }) {
  if (typeof writeBytesAtomically !== 'function') throw new TypeError('Atomic profile writer is required.');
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
    const metadata = readPngMetadata(bytes);
    const profile = validateRoleplayProfile(metadata);
    if (profile.kind !== kind || profile.id !== id) throw new TypeError('Invalid profile identity.');
    const order = Number.isSafeInteger(metadata.display_order) && metadata.display_order > 0 ? metadata.display_order : null;
    return { profile, bytes, order };
  }
  async function listRecords() {
    const result = [];
    for (const kind of ['persona', 'character']) {
      let entries;
      try { entries = await fileSystem.readdir(folder(kind), { withFileTypes: true }); }
      catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.png') || entry.name.endsWith('.source.png')) continue;
        const id = entry.name.slice(0, -4);
        try { const { profile, order } = await read(kind, id); result.push({ profile, order }); }
        catch (error) { if (!(error instanceof TypeError) && !['ENOENT', 'EPERM', 'EACCES'].includes(error.code)) throw error; }
      }
    }
    return result.sort((a, b) => (a.order ?? 0) - (b.order ?? 0)
      || a.profile.name.localeCompare(b.profile.name) || a.profile.id.localeCompare(b.profile.id));
  }
  async function list() { return (await listRecords()).map(record => record.profile); }
  return Object.freeze({
    list,
    async save({ id, copyFromId, kind, name, description, iconPng, sourcePng } = {}) {
      if (id !== undefined && copyFromId !== undefined) throw new TypeError('Cannot edit and duplicate simultaneously.');
      if (iconPng && (iconPng.length < 24 || iconPng.readUInt32BE(16) !== iconPng.readUInt32BE(20)
          || iconPng.readUInt32BE(16) > 512 || iconPng.readUInt32BE(16) < 1)) throw new TypeError('Icon must be square.');
      const existing = id ? await read(kind, id) : null;
      const copied = copyFromId === undefined ? null : await read(kind, copyFromId);
      const profile = validateRoleplayProfile({ id: id || createId(), kind, name, description,
        has_icon: iconPng === null ? false : iconPng !== undefined ? true : existing?.profile.has_icon ?? copied?.profile.has_icon ?? false });
      if (copyFromId !== undefined && profile.id === copyFromId) throw new Error('Duplicate profile identity collision.');
      const image = iconPng === null ? emptyPng : iconPng ?? existing?.bytes ?? copied?.bytes ?? emptyPng;
      const order = existing ? existing.order : (await listRecords()).reduce((max, record) =>
        record.profile.kind === kind ? Math.max(max, record.order ?? 0) : max, 0) + 1;
      if (order !== null && !Number.isSafeInteger(order)) throw new RangeError('Profile order exceeded.');
      const metadata = order === null ? profile : { ...profile, display_order: order };
      const bytes = writePngMetadata(image, metadata, kind === 'character' ? {
        characterCard: { name: profile.name, description: profile.description, spec: 'chara_card_v2', spec_version: '2.0',
          data: { name: profile.name, description: profile.description } },
      } : {});
      await fileSystem.mkdir(folder(kind), { recursive: true });
      const target = filename(kind, profile.id);
      const source = target + '.source.png';
      let sourceImage = sourcePng;
      if (!sourceImage && iconPng === undefined && copied?.profile.has_icon) {
        const original = filename(kind, copyFromId) + '.source.png';
        try {
          const stat = await fileSystem.lstat(original);
          if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 64 * 1024 * 1024) throw new TypeError('Invalid icon source.');
          sourceImage = await fileSystem.readFile(original);
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      const validatedSource = sourceImage ? writePngMetadata(sourceImage, profile) : null;
      if (!existing) {
        await fileSystem.writeFile(target, bytes, { flag: 'wx' });
        try {
          if (validatedSource) await fileSystem.writeFile(source, validatedSource, { flag: 'wx' });
        } catch (error) {
          await fileSystem.unlink(target);
          throw error;
        }
      } else {
        if (validatedSource) await writeBytesAtomically(source, validatedSource);
        await writeBytesAtomically(target, bytes);
      }
      if (existing && iconPng !== undefined && !sourcePng) await fileSystem.unlink(source).catch((error) => { if (error.code !== 'ENOENT') throw error; });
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
