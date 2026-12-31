import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';

// 公開配置の入力は変更せず、固定資産のサイズと指紋を照合する。
export function createPublicModelInspector({ resolveAsset }) {
  if (typeof resolveAsset !== 'function') throw new TypeError('An asset resolver is required.');
  const verified = new Map();
  async function inspect(id, directory, { signal } = {}) {
    const asset = resolveAsset(id);
    if (asset.format !== 'file' || typeof asset.entry !== 'string' || path.basename(asset.entry) !== asset.entry) return null;
    const file = path.join(directory, asset.entry);
    let info;
    try {
      info = await lstat(file);
      if (!info.isFile() || info.isSymbolicLink() || path.relative(file, await realpath(file)) !== ''
          || info.size !== asset.bytes) return null;
    } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    signal?.throwIfAborted();
    const stamp = [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs, asset.sha256].join(':');
    if (verified.get(file) !== stamp) {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(file, { signal })) hash.update(chunk);
      const after = await lstat(file);
      if (hash.digest('hex') !== asset.sha256 || after.size !== info.size || after.mtimeMs !== info.mtimeMs
          || after.ctimeMs !== info.ctimeMs || after.ino !== info.ino) return null;
      if (verified.size >= 64) verified.delete(verified.keys().next().value);
      verified.set(file, stamp);
    }
    return { id, version: asset.version, directory };
  }
  return inspect;
}
