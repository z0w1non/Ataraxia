import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, constants } from 'node:fs';
import { copyFile, lstat, mkdir, open, readFile, readdir, realpath, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

const prefix = '.ataraxia-gguf-';
const stageName = /^\.ataraxia-gguf-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;
async function regularFile(file) {
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || path.relative(file, await realpath(file)) !== '') {
    throw new Error('取得作業ファイルを確認できません。');
  }
  return info;
}
async function digestFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

export async function isInstalledTextModel(model, directory) {
  const file = path.resolve(directory, model.file);
  try {
    const info = await regularFile(file);
    return info.size === model.bytes && await digestFile(file) === model.sha256;
  } catch (error) { if (error.code === 'ENOENT') return false; throw error; }
}

async function acquireLock(folder) {
  const file = path.join(folder, 'active.lock');
  const create = async () => {
    const handle = await open(file, 'wx', 0o600);
    await handle.writeFile(String(process.pid));
    return handle;
  };
  try { return await create(); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const before = await regularFile(file);
    const owner = await readFile(file, 'utf8');
    if (!/^[1-9][0-9]*$/u.test(owner) || Number(owner) === process.pid) throw error;
    try { process.kill(Number(owner), 0); throw error; }
    catch (check) { if (check.code !== 'ESRCH') throw check; }
    const after = await regularFile(file);
    if (before.ino !== after.ino || before.mtimeMs !== after.mtimeMs || await readFile(file, 'utf8') !== owner) throw error;
    await unlink(file);
    return create();
  }
}

// 取消や通信失敗時に所有マーカー付きの部分取得だけを残す。
export async function prepareResumableTextModelStage(model, directory) {
  const root = path.resolve(directory);
  await mkdir(root, { recursive: true });
  if (path.relative(root, await realpath(root)) !== '' || !(await lstat(root)).isDirectory()) {
    throw new Error('モデル保存先にリンクを使用できません。');
  }
  const destination = path.join(root, model.file);
  try {
    await regularFile(destination);
    if (!model.sha256 || await digestFile(destination) !== model.sha256) throw new Error('既存モデルが取得対象と一致しません。');
    return { existing: true };
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const identity = JSON.stringify({ owner: 'ataraxia-gguf-v1', file: model.file, url: model.url,
    bytes: model.bytes ?? null, sha256: model.sha256 });
  let folder, lock;
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || !stageName.test(entry.name)) continue;
    const candidate = path.join(root, entry.name);
    try {
      if (path.relative(candidate, await realpath(candidate)) !== '') continue;
      const marker = path.join(candidate, 'owner.json');
      await regularFile(marker);
      if (await readFile(marker, 'utf8') !== identity) continue;
      const partial = path.join(candidate, 'model.partial');
      const info = await regularFile(partial);
      if (info.size > (model.bytes ?? 8 * 1024 ** 3)) continue;
      lock = await acquireLock(candidate);
      folder = candidate;
      break;
    } catch (error) {
      if (['ENOENT', 'EEXIST'].includes(error.code)) continue;
      // 所有を確認できない既存ファイルは変更しない。
    }
  }
  if (!folder) {
    folder = path.join(root, prefix + randomUUID());
    await mkdir(folder);
    await writeFile(path.join(folder, 'owner.json'), identity, { flag: 'wx', mode: 0o600 });
    await writeFile(path.join(folder, 'model.partial'), '', { flag: 'wx', mode: 0o600 });
    lock = await acquireLock(folder);
  }
  const partial = path.join(folder, 'model.partial');
  let handle, size;
  try {
    const before = await regularFile(partial);
    handle = await open(partial, constants.O_WRONLY | constants.O_APPEND | (constants.O_NOFOLLOW ?? 0));
    const after = await handle.stat();
    if ((before.dev !== 0 && before.dev !== after.dev) || before.ino !== after.ino || before.size !== after.size) {
      throw new Error('取得作業ファイルが変化しました。');
    }
    size = after.size;
  } catch (error) {
    await handle?.close();
    await lock.close();
    await unlink(path.join(folder, 'active.lock'));
    throw error;
  }
  let remove = false, closed = false;
  return {
    ...(size ? { resumeFile: partial } : {}),
    async write(chunk) {
      let offset = 0;
      while (offset < chunk.length) {
        const { bytesWritten } = await handle.write(chunk, offset, chunk.length - offset);
        if (!bytesWritten) throw new Error('モデルの書き込みを継続できません。');
        offset += bytesWritten;
      }
    },
    async commit() {
      await handle.close(); closed = true;
      await copyFile(partial, destination, constants.COPYFILE_EXCL);
      remove = true;
    },
    async invalidate() { remove = true; },
    async discard() {
      if (!closed) await handle.close();
      await lock.close();
      await unlink(path.join(folder, 'active.lock'));
      if (remove) {
        await unlink(partial);
        await unlink(path.join(folder, 'owner.json'));
        await rmdir(folder);
      }
    },
  };
}
