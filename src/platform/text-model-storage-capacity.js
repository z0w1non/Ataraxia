import { lstat, realpath, statfs } from 'node:fs/promises';
import path from 'node:path';

export async function checkTextModelStorageCapacity(directory, required) {
  if (!path.isAbsolute(directory) || !Number.isSafeInteger(required) || required < 1) return false;
  let current = path.resolve(directory);
  for (;;) {
    try {
      const info = await lstat(current);
      if (!info.isDirectory() || info.isSymbolicLink() || path.relative(current, await realpath(current)) !== '') return false;
      const capacity = await statfs(current, { bigint: true });
      return capacity.bavail * capacity.bsize >= BigInt(required);
    } catch (error) {
      if (error.code !== 'ENOENT' || path.dirname(current) === current) return false;
      current = path.dirname(current);
    }
  }
}
