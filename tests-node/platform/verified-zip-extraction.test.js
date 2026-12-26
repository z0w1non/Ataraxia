import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { crc32, deflateRawSync } from 'node:zlib';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { extractVerifiedZip, safeAssetRelativePath } from '../../src/platform/verified-zip-extraction.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

const sha = data => createHash('sha256').update(data).digest('hex');
function zip(entries) {
  const locals = [], central = [];
  let offset = 0;
  for (const { name, data, link = false } of entries) {
    const label = Buffer.from(name), compressed = data.length ? deflateRawSync(data) : data;
    const method = data.length ? 8 : 0, checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(method, 8);
    local.writeUInt32LE(checksum, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(label.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(0x800, 8); entry.writeUInt16LE(method, 10);
    entry.writeUInt32LE(checksum, 16); entry.writeUInt32LE(compressed.length, 20); entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(label.length, 28); entry.writeUInt32LE((link ? 0xa000 : name.endsWith('/') ? 0x4000 : 0x8000) * 65536, 38);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, label, compressed); central.push(entry, label);
    offset += local.length + label.length + compressed.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

test('検証済み ZIP は固定したファイルだけを展開し、逸脱とリンクを拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  try {
    const archive = path.join(isolated.root, 'fixture.zip'), destination = path.join(isolated.root, 'content');
    await mkdir(destination);
    const data = Buffer.from('synthetic contents'), files = [{ path: 'dir/file.bin', bytes: data.length, sha256: sha(data) }];
    await writeFile(archive, zip([{ name: 'dir/', data: Buffer.alloc(0) }, { name: 'dir/file.bin', data }]));
    await extractVerifiedZip(archive, destination, files);
    assert.deepEqual(await readFile(path.join(destination, 'dir', 'file.bin')), data);
    for (const entry of [{ name: '../escape', data }, { name: 'dir/file.bin', data, link: true },
      { name: 'dir/file.bin', data: Buffer.from('wrong') }]) {
      await writeFile(archive, zip([entry]));
      await assert.rejects(extractVerifiedZip(archive, destination, files), { code: 'ASSET_INTEGRITY_FAILED' });
    }
    for (const name of ['../x', 'a\\b', 'C:/x', 'con.txt', '/x']) assert.equal(safeAssetRelativePath(name), false);
  } finally { isolated.cleanup(); }
});
