import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createComfyUiWorkspace } from './comfyui-workspace.js';
import { validateGeneratedPng } from './validate-generated-png.js';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// 所有ワークスペース内に作成した入力だけを処理終了時に除去する。
export function createComfyImageReferenceStage(workspace) {
  const prepare = createComfyUiWorkspace(workspace);
  return async (bytes, { signal } = {}) => {
    validateGeneratedPng(bytes);
    const root = await prepare({ signal }), input = path.join(root, 'input');
    try { await mkdir(input); } catch (error) { if (error.code !== 'EEXIST') throw error; }
    const info = await lstat(input);
    if (!info.isDirectory() || info.isSymbolicLink() || path.relative(input, await realpath(input)) !== '') {
      throw new Error('Invalid ComfyUI input directory.');
    }
    const name = 'ataraxia-input-' + randomUUID() + '.png', file = path.join(input, name), expected = hash(bytes);
    signal?.throwIfAborted();
    await writeFile(file, bytes, { flag: 'wx', mode: 0o600 });
    let released = false;
    return { name, async release() {
      if (released) return;
      const current = await lstat(file);
      if (!current.isFile() || current.isSymbolicLink() || path.relative(file, await realpath(file)) !== ''
          || current.size !== bytes.length || hash(await readFile(file)) !== expected) {
        throw new Error('ComfyUI input ownership changed.');
      }
      await unlink(file); released = true;
    } };
  };
}
