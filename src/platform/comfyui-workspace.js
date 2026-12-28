import { lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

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
    const directory = await lstat(root), marker = path.join(root, '.ataraxia-owner');
    if (!directory.isDirectory() || directory.isSymbolicLink() || path.relative(root, await realpath(root)) !== '') {
      throw new Error('Unowned ComfyUI workspace.');
    }
    let info;
    for (let attempt = 0; ; attempt++) {
      try { info = await lstat(marker); break; }
      catch (error) {
        if (error.code !== 'ENOENT' || attempt >= 20) throw error;
        await delay(25, undefined, { signal });
      }
    }
    if (!directory.isDirectory() || directory.isSymbolicLink() || path.relative(root, await realpath(root)) !== ''
        || !info.isFile() || info.isSymbolicLink() || await readFile(marker, 'utf8') !== 'ataraxia-comfyui-workspace-v1') {
      throw new Error('Unowned ComfyUI workspace.');
    }
    signal?.throwIfAborted();
    return root;
  };
}

// ComfyUI は起動時に一時領域を整理するため、GPU ごとに所有領域を分ける。
export async function prepareComfyUiGpuTemporaryDirectory(workspace, gpuId) {
  if (!/^GPU-[A-Za-z0-9-]+$/u.test(gpuId ?? '') || !path.isAbsolute(workspace)) throw new TypeError('Invalid GPU workspace.');
  const id = randomUUID(), parent = path.join(workspace, 'runtime-' + id), marker = path.join(parent, '.ataraxia-owner');
  await mkdir(parent);
  await writeFile(marker, id, { flag: 'wx' });
  const regularDirectory = async directory => {
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink() || path.relative(directory, await realpath(directory)) !== '') {
      throw new Error('Unowned GPU workspace.');
    }
  };
  await regularDirectory(parent);
  const temporary = path.join(parent, 'temp');
  await mkdir(temporary);
  await regularDirectory(temporary);
  let cleanup;
  return Object.freeze({ directory: temporary, cleanup: () => cleanup ??= (async () => {
    if (path.dirname(parent) !== workspace || path.basename(parent) !== 'runtime-' + id) throw new Error('Invalid GPU workspace.');
    await regularDirectory(parent);
    const info = await lstat(marker);
    if (!info.isFile() || info.isSymbolicLink() || await readFile(marker, 'utf8') !== id) throw new Error('Unowned GPU workspace.');
    async function inspect(directory) {
      for (const entry of await readdir(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name), stat = await lstat(file);
        if (stat.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') throw new Error('Linked GPU workspace.');
        if (stat.isDirectory()) await inspect(file);
        else if (!stat.isFile()) throw new Error('Unexpected GPU workspace entry.');
      }
    }
    await inspect(parent);
    await rm(parent, { recursive: true });
  })() });
}
