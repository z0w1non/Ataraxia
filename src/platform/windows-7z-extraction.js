import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { safeAssetRelativePath } from './verified-zip-extraction.js';

const invalid = () => Object.assign(new Error('Unsafe or oversized 7z archive.'), { code: 'ASSET_INTEGRITY_FAILED' });

// Windows 同梱の tar を使用し、検査した通常ファイルとディレクトリだけを展開する。
export function validateWindowsArchiveListing(names, details, maxBytes) {
  const paths = names.split(/\r?\n/u).filter(Boolean);
  const rows = details.split(/\r?\n/u).filter(Boolean);
  if (!paths.length || paths.length !== rows.length || paths.length > 100000 || !Number.isSafeInteger(maxBytes) || maxBytes < 1) throw invalid();
  let total = 0;
  const seen = new Set();
  for (let index = 0; index < paths.length; index++) {
    const name = paths[index], row = /^([d-])[rwxstST-]{9}\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\d+\s+\S+\s+(.+)$/u.exec(rows[index]);
    const relative = name.endsWith('/') ? name.slice(0, -1) : name;
    if (!row || row[3] !== name || !safeAssetRelativePath(relative) || seen.has(relative.toLowerCase())
        || (row[1] === 'd') !== name.endsWith('/')) throw invalid();
    seen.add(relative.toLowerCase());
    total += Number(row[2]);
    if (!Number.isSafeInteger(total) || total > maxBytes) throw invalid();
  }
  return { count: paths.length, bytes: total };
}

export function createWindows7zExtractor({ run = promisify(execFile), platform = process.platform,
  systemRoot = process.env.SystemRoot } = {}) {
  return async (archive, destination, maxBytes, { signal } = {}) => {
    if (platform !== 'win32' || !systemRoot || !path.isAbsolute(systemRoot)
        || !path.isAbsolute(archive) || !path.isAbsolute(destination)) throw invalid();
    const directory = path.join(systemRoot, 'System32');
    const executable = await realpath(path.join(directory, 'tar.exe'));
    if (path.relative(await realpath(directory), path.dirname(executable)) !== '') throw invalid();
    const input = await open(archive, 'r');
    try {
      const signature = Buffer.alloc(6);
      const { bytesRead } = await input.read(signature, 0, 6, 0);
      if (bytesRead !== 6 || signature.toString('hex') !== '377abcaf271c') throw invalid();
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
