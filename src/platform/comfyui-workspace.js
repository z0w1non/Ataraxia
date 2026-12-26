import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function createComfyUiWorkspace(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) throw new TypeError('An absolute workspace is required.');
  root = path.resolve(root);
  return async ({ signal } = {}) => {
    signal?.throwIfAborted();
    const parent = path.dirname(root);
    if (path.relative(parent, await realpath(parent)) !== '') throw new Error('Linked workspace parent.');
    try {
      await mkdir(root);
      await writeFile(path.join(root, '.ataraxia-owner'), 'ataraxia-comfyui-workspace-v1', { flag: 'wx' });
    } catch (error) { if (error.code !== 'EEXIST') throw error; }
    const directory = await lstat(root), marker = path.join(root, '.ataraxia-owner'), info = await lstat(marker);
    if (!directory.isDirectory() || directory.isSymbolicLink() || path.relative(root, await realpath(root)) !== ''
        || !info.isFile() || info.isSymbolicLink() || await readFile(marker, 'utf8') !== 'ataraxia-comfyui-workspace-v1') {
      throw new Error('Unowned ComfyUI workspace.');
    }
    signal?.throwIfAborted();
    return root;
  };
}
