import { createHash, randomUUID } from 'node:crypto';
import { constants, createReadStream, createWriteStream } from 'node:fs';
import { lstat, mkdir, realpath, copyFile, unlink, statfs, open, readdir } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { inspectSafetensors } from './safetensors-inspection.js';

async function regular(file, directory = false) {
  const info = await lstat(file);
  if (info.isSymbolicLink() || (directory ? !info.isDirectory() : !info.isFile())
      || path.relative(file, await realpath(file)) !== '') throw new Error('Linked or invalid model path.');
  return info;
}
async function ensureDirectory(directory) {
  try { await regular(directory, true); return; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const parent = path.dirname(directory);
  if (parent === directory) throw new Error('Invalid model directory.');
  await ensureDirectory(parent);
  try { await mkdir(directory); } catch (error) { if (error.code !== 'EEXIST') throw error; }
  await regular(directory, true);
}
async function digest(file) {
  const before = await regular(file);
  const hash = createHash('sha256');
  let bytes = 0;
  for await (const chunk of createReadStream(file)) { hash.update(chunk); bytes += chunk.length; }
  const after = await regular(file);
  if (before.size !== bytes || after.size !== bytes || before.mtimeMs !== after.mtimeMs || before.ino !== after.ino) {
    throw new Error('Model changed during inspection.');
  }
  return { bytes, sha256: hash.digest('hex') };
}

export function createLocalModelImportFiles() {
  return Object.freeze({
    async findExisting(directory, identity, extension) {
      let names;
      try { await regular(directory, true); names = await readdir(directory); }
      catch (error) { if (error.code === 'ENOENT') return null; throw error; }
      for (const name of names) {
        if (path.extname(name).toLowerCase() !== extension) continue;
        const file = path.join(directory, name);
        const info = await lstat(file);
        if (!info.isFile() || info.isSymbolicLink() || info.size !== identity.bytes) continue;
        const observed = await digest(file);
        if (observed.sha256 === identity.sha256) return file;
      }
      return null;
    },
    async inspect(file) {
      await regular(file);
      const extension = path.extname(file).toLowerCase();
      if (extension === '.safetensors') await inspectSafetensors(file);
      else {
        const handle = await open(file, 'r');
        try {
          const header = Buffer.alloc(8);
          const { bytesRead } = await handle.read(header, 0, 8, 0);
          if (bytesRead !== 8 || (extension === '.gguf'
            ? header.toString('ascii', 0, 4) !== 'GGUF' || ![2, 3].includes(header.readUInt32LE(4))
            : extension !== '.bin' || header.readUInt32LE(0) !== 0x67676d6c)) throw new Error('Invalid model header.');
        } finally { await handle.close(); }
      }
      return digest(file);
    },
    async copy(source, destination, expected, { signal, onProgress = () => {} } = {}) {
      signal?.throwIfAborted();
      await regular(source);
      const directory = path.dirname(destination);
      await ensureDirectory(directory);
      try {
        const existing = await digest(destination);
        signal?.throwIfAborted();
        if (existing.bytes === expected.bytes && existing.sha256 === expected.sha256) return { reused: true };
        throw Object.assign(new Error('A different model already has this name.'), { code: 'MODEL_NAME_CONFLICT' });
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      const space = await statfs(directory);
      if (BigInt(space.bavail) * BigInt(space.bsize) < BigInt(expected.bytes) * 2n) {
        throw Object.assign(new Error('Insufficient disk space.'), { code: 'MODEL_SPACE_INSUFFICIENT' });
      }
      const temporary = path.join(directory, '.ataraxia-import-' + randomUUID() + '.tmp');
      let created = false, bytes = 0;
      const hash = createHash('sha256');
      const verify = new Transform({ transform(chunk, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > expected.bytes) { callback(new Error('Model size changed.')); return; }
        hash.update(chunk); onProgress(bytes); callback(null, chunk);
      } });
      try {
        const output = createWriteStream(temporary, { flags: 'wx', mode: 0o600 });
        output.once('open', () => { created = true; });
        await pipeline(createReadStream(source), verify, output, { signal });
        if (bytes !== expected.bytes || hash.digest('hex') !== expected.sha256) throw new Error('Model integrity failed.');
        signal?.throwIfAborted();
        await regular(directory, true);
        // 排他的コピーで既存ファイルを保護する。公開先も照合してから登録する。
        await copyFile(temporary, destination, constants.COPYFILE_EXCL);
        const published = await regular(destination);
        try {
          signal?.throwIfAborted();
          const observed = await digest(destination);
          if (observed.bytes !== expected.bytes || observed.sha256 !== expected.sha256) throw new Error('Published model integrity failed.');
        } catch (error) {
          const current = await regular(destination);
          if (current.ino === published.ino && current.dev === published.dev) await unlink(destination);
          throw error;
        }
        return { reused: false };
      } finally {
        if (created) await unlink(temporary);
      }
    },
  });
}
