import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ownerFile = '.ataraxia-test-owner';
const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function assertNoLinks(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    const info = await lstat(entryPath);
    if (info.isSymbolicLink()) throw new Error('Refusing to remove a diagnostic CLI fixture containing a link.');
    if (info.isDirectory()) await assertNoLinks(entryPath);
  }
}

async function removeOwnedRoot(root, ownerId) {
  const tempRoot = await realpath(os.tmpdir());
  const actualRoot = await realpath(root);
  const relative = path.relative(tempRoot, actualRoot);
  const rootInfo = await lstat(actualRoot);
  const markerInfo = await lstat(path.join(actualRoot, ownerFile));
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)
      || !rootInfo.isDirectory() || rootInfo.isSymbolicLink() || !markerInfo.isFile() || markerInfo.isSymbolicLink()
      || await readFile(path.join(actualRoot, ownerFile), 'utf8') !== ownerId) {
    throw new Error('Refusing to remove an unowned diagnostic CLI fixture.');
  }
  await assertNoLinks(actualRoot);
  await rm(actualRoot, { recursive: true, force: false });
}

function readStoredEntries(bytes) {
  const entries = new Map();
  let offset = 0;
  while (offset + 30 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    const size = bytes.readUInt32LE(offset + 18);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    entries.set(bytes.toString('utf8', nameStart, nameStart + nameLength), bytes.subarray(dataStart, dataStart + size));
    offset = dataStart + size;
  }
  return entries;
}

test('診断回収CLIは相対OS環境pathを無視してuser data既定logsからZIPを生成する', async () => {
  const ownerId = randomUUID();
  const root = await mkdtemp(path.join(os.tmpdir(), `ataraxia-diagnostic-cli-${ownerId}-`));
  await writeFile(path.join(root, ownerFile), ownerId, { encoding: 'utf8', flag: 'wx' });
  try {
    const env = { ...process.env, HOME: root, USERPROFILE: root,
      LOCALAPPDATA: 'relative-local-appdata', XDG_CONFIG_HOME: 'relative-xdg-config' };
    const applicationRoot = process.platform === 'win32' ? path.join(root, 'AppData', 'Local', 'Ataraxia')
      : process.platform === 'darwin' ? path.join(root, 'Library', 'Application Support', 'Ataraxia')
        : path.join(root, '.config', 'Ataraxia');
    const logs = path.join(applicationRoot, 'logs');
    await mkdir(logs, { recursive: true });
    const sentinel = `synthetic-diagnostic-${ownerId}`;
    await writeFile(path.join(logs, 'ataraxia-startup.jsonl'), JSON.stringify({ event: sentinel }), { flag: 'wx' });
    const output = path.join(root, 'diagnostics.zip');
    const entry = fileURLToPath(new URL('../../scripts/collect-diagnostics.js', import.meta.url));
    const result = spawnSync(process.execPath, [entry, '--output', output], {
      cwd: repositoryRoot, env, encoding: 'utf8', timeout: 5_000, windowsHide: true,
    });

    assert.equal(result.error, undefined, result.error?.message);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    const archive = readStoredEntries(await readFile(output));
    assert.deepEqual([...archive.keys()], ['diagnostics-manifest.json', 'ataraxia-startup.jsonl']);
    assert.match(archive.get('ataraxia-startup.jsonl').toString('utf8'), new RegExp(sentinel, 'u'));
    const manifest = JSON.parse(archive.get('diagnostics-manifest.json').toString('utf8'));
    assert.deepEqual(manifest.included_logs.map(({ name }) => name), ['ataraxia-startup.jsonl']);
  } finally {
    await removeOwnedRoot(root, ownerId);
  }
});
