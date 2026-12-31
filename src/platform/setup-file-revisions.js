import { createHash } from 'node:crypto';
import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// 表示キャッシュの無効化専用。導入物の真正性は既存の検証経路で確認する。
export async function setupPathRevision(paths) {
  const hash = createHash('sha256');
  let count = 0;
  async function visit(file, knownInfo) {
    if (++count > 100000) throw new RangeError('Revision scan limit exceeded.');
    let info;
    try { info = knownInfo ?? await lstat(file); }
    catch (error) { if (error.code !== 'ENOENT') throw error; hash.update('missing\0' + file + '\0'); return; }
    hash.update([file, info.mode, info.size, info.mtimeMs, info.ctimeMs, info.ino].join('\0') + '\0');
    if (info.isDirectory() && !info.isSymbolicLink()) {
      const names = await readdir(file); names.sort();
      for (let offset = 0; offset < names.length; offset += 32) {
        const children = names.slice(offset, offset + 32).map(name => path.join(file, name));
        const infos = await Promise.all(children.map(child => lstat(child)));
        for (let i = 0; i < children.length; i++) await visit(children[i], infos[i]);
      }
    }
  }
  try {
    for (const file of paths.filter(Boolean)) await visit(file);
    return hash.digest('hex');
  } catch { return null; }
}

export async function setupManagedAssetRevision(root, asset) {
  const pointer = path.join(root, 'active-' + asset.id + '.json');
  const paths = [pointer, path.join(root, '.owner'), path.join(root + '-manual', asset.id)];
  try {
    const info = await lstat(pointer);
    if (info.isFile() && !info.isSymbolicLink() && info.size < 65536) {
      const record = JSON.parse(await readFile(pointer, 'utf8'));
      const prefix = 'version-' + asset.sha256 + '-';
      if (typeof record.directory === 'string' && record.directory.startsWith(prefix)
          && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(record.directory.slice(prefix.length))) {
        paths.push(path.join(root, record.directory));
      }
    }
  } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) return null; }
  const revision = await setupPathRevision(paths);
  return revision && createHash('sha256').update(JSON.stringify([asset.id, asset.version, asset.sha256, revision])).digest('hex');
}

export async function setupModelDirectoryRevision(directories, settings) {
  try {
    const files = [];
    for (const directory of [...new Set(directories.filter(Boolean))].sort()) {
      try {
        const names = await readdir(directory);
        files.push(...names.filter(name => name.toLowerCase().endsWith('.gguf')).sort().map(name => path.join(directory, name)));
        files.push('directory:' + directory);
      } catch (error) { if (error.code !== 'ENOENT') throw error; files.push('missing:' + directory); }
    }
    const actual = files.filter(file => !file.startsWith('directory:') && !file.startsWith('missing:'));
    const revision = await setupPathRevision(actual);
    return revision && createHash('sha256').update(JSON.stringify([files, settings, revision])).digest('hex');
  } catch { return null; }
}
