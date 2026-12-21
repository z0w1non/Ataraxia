import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { extractFile, listPackage } from '@electron/asar';
import { shouldIgnoreElectronPackagePath } from '../src/platform/electron-packaging.js';
import { assertWindowsGuiExecutable } from '../src/platform/windows-gui-executable.js';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function comparePackageFingerprints(expected, actual) {
  const missing = [];
  const changed = [];
  for (const [name, fingerprint] of expected) {
    if (!actual.has(name)) missing.push(name);
    else if (actual.get(name) !== fingerprint) changed.push(name);
  }
  return { passed: expected.size > 0 && !missing.length && !changed.length, missing, changed };
}

async function hashFile(file) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file)) digest.update(chunk);
  return digest.digest('hex');
}

export async function verifyDesktopPackage(root) {
  const bundle = path.join(root, 'dist', 'electron-windows-x64', 'Ataraxia-win32-x64');
  const actualBundle = await realpath(bundle);
  if (actualBundle !== path.resolve(bundle) || !(await lstat(bundle)).isDirectory()) {
    throw new Error('標準配布先の実パスを確認できません。');
  }
  const archive = path.join(bundle, 'resources', 'app.asar');
  const executable = path.join(bundle, 'Ataraxia.exe');
  const handle = await open(executable, 'r');
  const header = Buffer.alloc(4096);
  let executableBytes;
  try { const { bytesRead } = await handle.read(header); executableBytes = header.subarray(0, bytesRead); }
  finally { await handle.close(); }
  assertWindowsGuiExecutable(executableBytes);
  const pe = executableBytes.readUInt32LE(0x3c);
  if (executableBytes.readUInt16LE(pe + 4) !== 0x8664) throw new Error('配布実行ファイルがx64ではありません。');
  const expected = new Map();
  async function visit(relative) {
    const full = path.join(root, relative);
    if (shouldIgnoreElectronPackagePath(root, full)) return;
    const stat = await lstat(full);
    if (stat.isSymbolicLink()) throw new Error('配布元にシンボリックリンクがあります。');
    if (stat.isDirectory()) {
      for (const entry of await readdir(full)) await visit(path.join(relative, entry));
    } else if (stat.isFile()) expected.set(relative.replaceAll('\\', '/'), await hashFile(full));
  }
  for (const directory of ['src', 'locales', 'assets']) await visit(directory);
  const archiveNames = new Set(listPackage(archive).map((name) => name.replaceAll('\\', '/').replace(/^\/+/, '')));
  const actual = new Map();
  for (const name of expected.keys()) {
    if (archiveNames.has(name)) actual.set(name, hash(extractFile(archive, name.replaceAll('/', path.sep))));
  }
  return { ...comparePackageFingerprints(expected, actual), platform: 'win32', arch: 'x64',
    checked_files: expected.size, executable_sha256: await hashFile(executable), archive_sha256: await hashFile(archive) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const report = await verifyDesktopPackage(root);
  console.log(JSON.stringify(report));
  if (!report.passed) process.exitCode = 1;
}
