import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { validateWindowsArchiveListing } from './windows-7z-extraction.js';

// 検証済み公式 ZIP を新規所有ディレクトリに展開する。
export function createWindowsZipInventoryExtractor({ run = promisify(execFile), platform = process.platform,
  systemRoot = process.env.SystemRoot } = {}) {
  return async (archive, destination, maxBytes, { signal } = {}) => {
    if (platform !== 'win32' || !systemRoot || !path.isAbsolute(systemRoot)
        || !path.isAbsolute(archive) || !path.isAbsolute(destination)) throw new TypeError('Windows ZIP extraction requires absolute paths.');
    const directory = path.join(systemRoot, 'System32');
    const executable = await realpath(path.join(directory, 'tar.exe'));
    if (path.relative(await realpath(directory), path.dirname(executable)) !== '') throw new Error('Invalid tar location.');
    const input = await open(archive, 'r');
    try {
      const signature = Buffer.alloc(4);
      if ((await input.read(signature, 0, 4, 0)).bytesRead !== 4 || signature.toString('hex') !== '504b0304') {
        throw new Error('Invalid ZIP signature.');
      }
    } finally { await input.close(); }
    const options = { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 ** 2, timeout: 600000, signal };
    const names = await run(executable, ['-tf', archive], options);
    const details = await run(executable, ['-tvf', archive], options);
    const result = validateWindowsArchiveListing(names.stdout, details.stdout, maxBytes);
    signal?.throwIfAborted();
    await run(executable, ['-xf', archive, '-C', destination, '--no-same-owner', '--no-same-permissions'], options);
    return result;
  };
}
