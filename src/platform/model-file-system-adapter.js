import path from 'node:path';
import { readdir as nodeReaddir } from 'node:fs/promises';

export function createModelFileSystemAdapter({ readdir = nodeReaddir } = {}) {
  if (typeof readdir !== 'function') throw new TypeError('Model filesystem adapter requires a directory reader.');

  async function listModelFiles(directory, extensions = ['.gguf']) {
    if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
      throw new TypeError('Model directory must be an absolute path.');
    }
    if (!Array.isArray(extensions) || extensions.length === 0 || extensions.some((value) =>
      typeof value !== 'string' || !/^\.[A-Za-z0-9]{1,8}$/u.test(value))
      || new Set(extensions.map((value) => value.toLowerCase())).size !== extensions.length) {
      throw new TypeError('Model extensions must be unique dot-prefixed file suffixes.');
    }
    const allowed = new Set(extensions.map((value) => value.toLowerCase()));
    const root = path.resolve(directory);
    const pending = [root]; const results = [];
    while (pending.length) {
      const current = pending.pop();
      let children;
      try { children = await readdir(current, { withFileTypes: true }); }
      catch (error) { if (error?.code === 'ENOENT') continue; throw error; }
      for (const child of children) {
        if (!child || typeof child.name !== 'string' || child.name === '.' || child.name === '..'
            || child.name.includes('/') || child.name.includes('\\')) continue;
        if (child.isSymbolicLink()) continue;
        const fullPath = path.join(current, child.name);
        if (child.isDirectory()) pending.push(fullPath);
        else if (child.isFile() && allowed.has(path.extname(child.name).toLowerCase())) {
          results.push({ name: path.relative(root, fullPath).split(path.sep).join('/'), path: fullPath });
          if (results.length > 4096) throw new RangeError('Model inventory exceeds 4096 files.');
        }
      }
    }
    return results.sort((left, right) => left.name < right.name ? -1 : left.name > right.name ? 1 : 0);
  }

  return Object.freeze({ listModelFiles });
}
