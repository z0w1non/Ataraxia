import { lstat, open, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';

async function inspect(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file
      || path.extname(file).toLowerCase() !== '.wav') throw new TypeError('A local WAV file is required.');
  const info = await lstat(file);
  if (!info.isFile() || info.isSymbolicLink() || path.relative(file, await realpath(file)) !== '') throw new Error('Linked audio file.');
  return info;
}

const same = (a, b) => a.ino === b.ino && a.size === b.size
  && (a.dev === b.dev || (process.platform === 'win32' && (!a.dev || !b.dev)));

export async function readSelectedAudioFile(file, { signal } = {}) {
  signal?.throwIfAborted();
  const before = await inspect(file);
  if (before.size < 44 || before.size > 32 * 1024 ** 2) throw new RangeError('WAV size is invalid.');
  const handle = await open(file, 'r');
  try {
    const current = await handle.stat();
    if (!same(before, current)) throw new Error('Audio file changed.');
    const bytes = Buffer.alloc(current.size);
    for (let offset = 0; offset < bytes.length;) {
      signal?.throwIfAborted();
      const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
      if (!bytesRead) throw new Error('Audio file changed.');
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (!same(current, after) || current.mtimeMs !== after.mtimeMs || bytes.length !== current.size) throw new Error('Audio file changed.');
    signal?.throwIfAborted();
    return bytes;
  } finally { await handle.close(); }
}

export async function writeSelectedAudioFile(file, bytes, { signal } = {}) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.resolve(file) !== file
      || path.extname(file).toLowerCase() !== '.wav' || !(bytes instanceof Uint8Array) || bytes.length > 128 * 1024 ** 2 + 44) {
    throw new TypeError('Invalid WAV destination.');
  }
  signal?.throwIfAborted();
  const directory = path.dirname(file);
  if (path.relative(directory, await realpath(directory)) !== '') throw new Error('Linked audio destination.');
  const handle = await open(file, 'wx');
  let identity;
  try {
    identity = await handle.stat();
    await handle.writeFile(bytes, { signal });
    signal?.throwIfAborted();
  } catch (error) {
    await handle.close();
    const current = await lstat(file);
    if (identity?.ino && !current.isSymbolicLink() && current.ino === identity.ino && current.dev === identity.dev) await unlink(file);
    throw error;
  }
  await handle.close();
  return path.basename(file);
}
