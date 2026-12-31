import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { constants } from 'node:fs';
import { copyFile, lstat, mkdir, open, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';

async function fileDigest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

async function prepareModelStage(model, directory) {
  const root = path.resolve(directory);
  await mkdir(root, { recursive: true });
  const actual = await realpath(root);
  if (path.relative(root, actual) !== '' || !(await lstat(root)).isDirectory()) {
    throw new Error('モデル保存先にリンクを使用できません。');
  }
  const destination = path.join(root, model.file);
  try {
    const info = await lstat(destination);
    if (!info.isFile() || info.isSymbolicLink() || await fileDigest(destination) !== model.sha256) {
      throw new Error('既存モデルが取得対象と一致しません。既存ファイルは変更していません。');
    }
    return { existing: true };
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const temporary = path.join(root, `.${model.file}.${randomUUID()}.download`);
  const handle = await open(temporary, 'wx', 0o600);
  let closed = false;
  const close = async () => { if (!closed) { await handle.close(); closed = true; } };
  return {
    async write(chunk) {
      let offset = 0;
      while (offset < chunk.length) {
        const { bytesWritten } = await handle.write(chunk, offset, chunk.length - offset);
        if (!bytesWritten) throw new Error('モデルの書き込みを継続できません。');
        offset += bytesWritten;
      }
    },
    async commit() {
      await close();
      await copyFile(temporary, destination, constants.COPYFILE_EXCL);
    },
    async discard() { await close(); await unlink(temporary); },
  };
}

export function createDefaultModelDownloadPort({ fetchImpl = globalThis.fetch, prepareStage = prepareModelStage } = {}) {
  if (typeof fetchImpl !== 'function' || typeof prepareStage !== 'function') throw new TypeError('モデル取得ポートが不正です。');
  return async (model, directory, { signal, resumeFile, onProgress = () => {}, validateGguf = false,
    allowUnverified = false } = {}) => {
    if (!model || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(?:gguf|bin)$/u.test(model.file)
        || (!(allowUnverified === true && model.sha256 === null) && !/^[a-f0-9]{64}$/u.test(model.sha256 ?? ''))
        || (model.bytes !== undefined && (!Number.isSafeInteger(model.bytes) || model.bytes < 4 || model.bytes > 256 * 1024 ** 3))
        || typeof onProgress !== 'function' || typeof directory !== 'string' || !directory.trim()) {
      throw new TypeError('モデル取得対象が不正です。');
    }
    const maxBytes = model.bytes ?? 8 * 1024 ** 3;
    const url = new URL(model.url);
    if (url.protocol !== 'https:' || url.hostname !== 'huggingface.co' || url.username || url.password || url.port) {
      throw new TypeError('モデル取得元が不正です。');
    }
    const stage = await prepareStage(model, directory);
    if (stage.existing) return 'existing';
    try {
      const hash = createHash('sha256');
      let total = 0;
      let magic = Buffer.alloc(0);
      function checkMagic(chunk) {
        if (!validateGguf || magic.length >= 4) return;
        magic = Buffer.concat([magic, chunk.subarray(0, 4 - magic.length)]);
        if (magic.length === 4 && magic.toString('ascii') !== 'GGUF') {
          throw Object.assign(new Error('GGUF 形式を確認できません。'), { invalidModel: true });
        }
      }
      if (stage.resumeFile) {
        for await (const chunk of createReadStream(stage.resumeFile)) {
          signal?.throwIfAborted();
          total += chunk.length; checkMagic(chunk); hash.update(chunk);
        }
      } else if (resumeFile !== undefined) {
        const root = await realpath(directory);
        const file = path.resolve(resumeFile);
        const prefix = `.${model.file}.`;
        const name = path.basename(file);
        const id = name.slice(prefix.length, -'.download'.length);
        if (path.relative(root, path.dirname(file)) !== '' || !name.startsWith(prefix) || !name.endsWith('.download')
            || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u.test(id)) {
          throw new Error('再開ファイルの場所または名前が不正です。');
        }
        const info = await lstat(file, { bigint: true });
        if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1n || info.size < 1n || info.size >= BigInt(maxBytes)
            || info.size > BigInt(maxBytes) || path.relative(file, await realpath(file)) !== '') throw new Error('再開ファイルを確認できません。');
        const handle = await open(file, 'r');
        try {
          const opened = await handle.stat({ bigint: true });
          if ((info.dev !== 0n && opened.dev !== info.dev) || opened.ino !== info.ino || opened.size !== info.size) throw new Error('再開ファイルが変化しました。');
          for await (const chunk of handle.createReadStream({ autoClose: false })) {
            signal?.throwIfAborted();
            total += chunk.length; checkMagic(chunk); hash.update(chunk); await stage.write(chunk);
          }
          if (BigInt(total) !== info.size) throw new Error('再開ファイルが変化しました。');
        } finally { await handle.close(); }
      }
      let current = url;
      let response;
      for (let count = 0; total !== model.bytes && count <= 5; count++) {
        response = await fetchImpl(current.href, { signal, redirect: 'manual', credentials: 'omit', referrerPolicy: 'no-referrer',
          ...(total ? { headers: { Range: `bytes=${total}-` } } : {}) });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        const location = response.headers.get('location');
        await response.body?.cancel();
        if (!location || count === 5) throw new Error('モデル取得の転送先を確認できません。');
        current = new URL(location, current);
        if (current.protocol !== 'https:' || current.username || current.password || current.port
            || !(current.hostname === 'huggingface.co' || current.hostname.endsWith('.huggingface.co')
              || current.hostname.endsWith('.hf.co'))) throw new Error('モデル取得の転送先が不正です。');
      }
      if (response && ([408, 425, 429].includes(response.status) || response.status >= 500)) {
        await response.body?.cancel();
        throw Object.assign(new Error('モデル取得元が一時的に利用できません。'), { code: 'ASSET_HTTP_UNAVAILABLE' });
      }
      if (response && total) {
        const range = /^bytes (\d+)-(\d+)\/(\d+)$/u.exec(response.headers.get('content-range') ?? '');
        if (response.status !== 206 || !range || Number(range[1]) !== total
            || Number(range[2]) + 1 !== Number(range[3]) || Number(range[3]) > maxBytes) {
          await response.body?.cancel();
          throw new Error('取得再開の範囲応答を確認できません。');
        }
      }
      if (response && (!response.ok || !response.body?.getReader)) throw new Error(`モデル取得に失敗しました。HTTP ${response.status}`);
      const reader = response?.body.getReader();
      if (reader) try {
        for (;;) {
          signal?.throwIfAborted();
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = Buffer.from(value);
          total += chunk.length;
          if (total > maxBytes) throw new RangeError('モデルの取得サイズが上限を超えました。');
          checkMagic(chunk);
          hash.update(chunk);
          await stage.write(chunk);
          onProgress({ received: total, total: model.bytes ?? null });
        }
      } catch (error) { await reader.cancel().catch(() => {}); throw error; }
      finally { reader.releaseLock(); }
      if (model.bytes !== undefined && total < model.bytes) throw Object.assign(new Error('モデル取得の容量が不足し途中で終了しました。'), { code: 'ECONNRESET' });
      const digest = hash.digest('hex');
      if (!total || (model.bytes !== undefined && total !== model.bytes) || (model.sha256 !== null && digest !== model.sha256)
          || (validateGguf && magic.length !== 4)) {
        await stage.invalidate?.();
        throw new Error('モデルの容量またはSHA-256が一致しません。');
      }
      signal?.throwIfAborted();
      await stage.commit();
      return 'installed';
    } catch (error) {
      if (error.invalidModel) await stage.invalidate?.();
      throw error;
    } finally { await stage.discard(); }
  };
}
