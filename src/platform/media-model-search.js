import { createHash } from 'node:crypto';
import path from 'node:path';

// 探索結果の識別子だけを画面へ渡す。登録時にも現在の探索先から解決する。
export function createMediaModelSearch({ getDirectories, listModelFiles, inspectInventory = async files => files }) {
  async function entries() {
    const result = new Map();
    for (const [index, directory] of getDirectories().entries()) {
      const files = await listModelFiles(directory, ['.safetensors']);
      for (const file of files) {
        const relative = path.relative(directory, file.path);
        if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) continue;
        const absolute = path.resolve(file.path);
        const id = createHash('sha256').update(process.platform === 'win32' ? absolute.toLowerCase() : absolute).digest('hex');
        if (!result.has(id)) result.set(id, { id, name: (index + 1) + ' / ' + file.name, path: file.path });
        if (result.size > 4096) throw new RangeError('Media model inventory exceeds 4096 files.');
      }
    }
    return result;
  }
  return Object.freeze({
    async list() {
      const files = [...(await entries()).values()];
      const annotated = await inspectInventory(files);
      return annotated.map(({ id, name, analysis }) => ({ id, name, ...(analysis ? { analysis } : {}) }));
    },
    async resolve(id) {
      if (typeof id !== 'string' || !/^[a-f0-9]{64}$/u.test(id)) throw new TypeError('Invalid media file ID.');
      const file = (await entries()).get(id);
      if (!file) throw new Error('Media model file is outside the current inventory.');
      return file.path;
    }
  });
}
