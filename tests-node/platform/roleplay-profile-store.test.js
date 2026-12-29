import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRoleplayProfileStore } from '../../src/platform/roleplay-profile-store.js';
import { readPngMetadata } from '../../src/platform/png-metadata.js';

test('ペルソナとキャラクターをPNGに保存し更新・削除できる', async () => {
  const files = new Map();
  const missing = () => Object.assign(new Error('missing'), { code: 'ENOENT' });
  const fs = {
    async mkdir() {},
    async lstat(file) { if (!files.has(file)) throw missing(); return { size: files.get(file).length, isFile: () => true, isSymbolicLink: () => false }; },
    async readFile(file) { if (!files.has(file)) throw missing(); return files.get(file); },
    async writeFile(file, bytes, options) { if (options?.flag === 'wx' && files.has(file)) throw new Error('exists'); files.set(file, bytes); },
    async rename(from, to) { files.set(to, files.get(from)); files.delete(from); },
    async unlink(file) { if (!files.delete(file)) throw missing(); },
    async readdir(folder) { return [...files.keys()].filter((file) => path.dirname(file) === folder).map((file) => ({ name: path.basename(file), isFile: () => true })); },
  };
  let n = 0;
  const store = createRoleplayProfileStore({ directory: '/data', fileSystem: fs, pathApi: path,
    writeBytesAtomically: async (file, bytes) => { await fs.writeFile(file + '.temporary', bytes, { flag: 'wx' }); await fs.rename(file + '.temporary', file); },
    createId: () => '123e4567-e89b-12d3-a456-' + String(++n).padStart(12, '0') });
  const profile = await store.save({ kind: 'character', name: '花', description: '{{user}}の友人' });
  assert.equal(profile.has_icon, false);
  assert.deepEqual(readPngMetadata([...files.values()][0]), { ...profile, display_order: 1 });
  await store.save({ ...profile, name: '花子' });
  assert.equal((await store.list())[0].name, '花子');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  await store.save({ ...profile, name: '花子', iconPng: png, sourcePng: png });
  assert.equal((await store.list()).length, 1);
  assert.match(await store.iconSource('character', profile.id), /^data:image\/png;base64,/u);
  assert.match(await store.icon('character', profile.id), /^data:image\/png;base64,/u);
  const duplicate = await store.save({ copyFromId: profile.id, kind: 'character', name: 'A', description: '編集した説明' });
  assert.notEqual(duplicate.id, profile.id);
  assert.equal(duplicate.has_icon, true);
  assert.match(await store.iconSource('character', duplicate.id), /^data:image\/png;base64,/u);
  assert.equal((await store.list()).find(item => item.id === profile.id).name, '花子');
  assert.deepEqual((await store.list()).map(item => item.id), [profile.id, duplicate.id]);
  await store.save({ ...profile, name: 'Z' });
  assert.deepEqual((await store.list()).map(item => item.id), [profile.id, duplicate.id]);
  await assert.rejects(store.save({ id: profile.id, copyFromId: profile.id, kind: 'character', name: '不正', description: '' }));
  await assert.rejects(store.save({ copyFromId: profile.id, kind: 'persona', name: '不正', description: '' }));
  await store.remove('character', duplicate.id);
  const readFile = fs.readFile;
  fs.readFile = async () => { throw Object.assign(new Error('busy'), { code: 'EPERM' }); };
  assert.deepEqual(await store.list(), []);
  await assert.rejects(store.icon('character', profile.id), { code: 'EPERM' });
  fs.readFile = readFile;
  await assert.rejects(store.remove('character', '../bad'));
  await store.remove('character', profile.id);
  assert.deepEqual(await store.list(), []);
});
