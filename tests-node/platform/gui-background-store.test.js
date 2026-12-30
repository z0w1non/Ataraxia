import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createGuiBackgroundStore } from '../../src/platform/gui-background-store.js';
import { createNodePathAdapter } from '../../src/platform/node-path-adapter.js';
import { readPngMetadata, writePngMetadata } from '../../src/platform/png-metadata.js';

test('生成 PNG は管理背景として登録し、元の画像を変更せず読み戻す', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const pathApi = createNodePathAdapter({ platform: 'linux' }).pathApi;
  const files = new Map();
  const fileSystem = {
    async mkdir() {},
    async lstat(file) { if (!files.has(file)) throw Object.assign(Error('missing'), { code: 'ENOENT' });
      return { size: files.get(file).length, isFile: () => true, isSymbolicLink: () => false }; },
    async readFile(file) { return files.get(file); },
    async writeFile(file, bytes) { if (files.has(file)) throw Object.assign(Error('exists'), { code: 'EEXIST' });
      files.set(file, Buffer.from(bytes)); },
    async readdir() { return [...files.keys()].map(file => ({ name: pathApi.basename(file), isFile: () => true })); }
  };
  const store = createGuiBackgroundStore({ directory: '/managed', fileSystem, platform: 'linux', pathApi });
  const original = Buffer.from(png);
  const id = await store.registerGenerated(png, '港');
  assert.equal(await store.registerGenerated(png, '港'), id);
  assert.deepEqual(await store.list([]), [{ id, name: '港' }]);
  assert.match(await store.readImage(id, []), /^data:image\/png;base64,/u);
  assert.deepEqual(png, original);
  await assert.rejects(store.registerGenerated(Buffer.from('invalid'), '港'));
});

test('動画は形式と容量を確認し、登録範囲内で元のバイト列を保持する', async () => {
  const pathApi = createNodePathAdapter({ platform: 'linux' }).pathApi;
  const video = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const files = new Map([['/source/movie.mp4', video], ['/source/bad.webm', Buffer.from('invalid')]]);
  const fileSystem = {
    async mkdir() {},
    async lstat(file) {
      if (!files.has(file)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
      return { size: files.get(file).length, isFile: () => true, isSymbolicLink: () => false };
    },
    async readFile(file) { return files.get(file); },
    async writeFile(file, bytes) {
      if (files.has(file)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
      files.set(file, Buffer.from(bytes));
    },
    async readdir(folder) {
      return [...files.keys()].filter(file => pathApi.dirname(file) === folder)
        .map(file => ({ name: pathApi.basename(file), isFile: () => true }));
    },
  };
  const store = createGuiBackgroundStore({ directory: '/managed', fileSystem, platform: 'linux', pathApi });
  await assert.rejects(store.importFiles(['/source/bad.webm']));
  await store.importFiles(['/source/movie.mp4']);
  const [imported] = await store.list([]);
  assert.equal(imported.kind, 'video');
  assert.equal(await store.readImage(imported.id, []), 'data:video/mp4;base64,' + video.toString('base64'));
  const scoped = await store.list(['/source']);
  const external = scoped.find(item => item.name === 'movie.mp4' && item.id !== imported.id);
  assert.ok(external);
  await assert.rejects(store.readImage(external.id, []));
  assert.deepEqual(files.get('/source/movie.mp4'), video);
});

test('PNGメタ情報は画像を保持して更新し、不正なPNGを拒否する', () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  const first = writePngMetadata(png, { kind: 'persona', name: '利用者' });
  assert.deepEqual(readPngMetadata(first), { kind: 'persona', name: '利用者' });
  const second = writePngMetadata(first, { kind: 'persona', name: '変更' });
  assert.deepEqual(readPngMetadata(second), { kind: 'persona', name: '変更' });
  assert.deepEqual(readPngMetadata(png), null);
  assert.throws(() => readPngMetadata(png.subarray(0, 20)));
});

test('背景の識別子は指定OSのパス規則に従う', () => {
  const storeFor = (platform) => createGuiBackgroundStore({
    directory: 'unused', fileSystem: {}, platform, pathApi: createNodePathAdapter({ platform }).pathApi,
  });
  const windows = storeFor('win32');
  assert.equal(windows.folderId('C:/Images/Photo.png'), windows.folderId('c:/images/photo.png'));
  const linux = storeFor('linux');
  assert.notEqual(linux.folderId('/Images/Photo.png'), linux.folderId('/images/photo.png'));
  assert.equal(linux.folderId('/images/./photo.png'), linux.folderId('/images/photo.png'));
  const mac = storeFor('darwin');
  assert.notEqual(mac.folderId('/Images/Photo.png'), mac.folderId('/images/photo.png'));
});

test('背景の取り込みと読み戻しはWindowsとPOSIXのパス境界で動作する', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  for (const [platform, root] of [['win32', 'C:/Backgrounds'], ['linux', '/backgrounds'], ['darwin', '/backgrounds']]) {
    const pathApi = createNodePathAdapter({ platform }).pathApi;
    const directory = pathApi.join(root, 'managed');
    const source = pathApi.join(root, 'source.png');
    const files = new Map([[source, png]]);
    const fileSystem = {
      async mkdir() {},
      async lstat(file) {
        if (!files.has(file)) throw Object.assign(new Error('missing'), { code: 'ENOENT' });
        return { size: files.get(file).length, isFile: () => true, isSymbolicLink: () => false };
      },
      async readFile(file) { return files.get(file); },
      async writeFile(file, bytes) {
        if (files.has(file)) throw Object.assign(new Error('exists'), { code: 'EEXIST' });
        files.set(file, bytes);
      },
      async readdir(folder) {
        return [...files.keys()].filter((file) => pathApi.dirname(file) === folder)
          .map((file) => ({ name: pathApi.basename(file), isFile: () => true }));
      },
    };
    const store = createGuiBackgroundStore({ directory, fileSystem, platform, pathApi });
    await store.importFiles([source, source]);
    const entries = await store.list([]);
    assert.equal(entries.length, 1, platform);
    assert.equal(entries[0].name, 'source.png', platform);
    const url = await store.readImage(entries[0].id, []);
    assert.equal(readPngMetadata(Buffer.from(url.split(',')[1], 'base64')).name, 'source.png', platform);
    await assert.rejects(store.readImage('unknown', []));
  }
});

test('背景の取り込みと追加フォルダを分離し、登録外の画像を読み取らない', async () => {
  const owner = randomUUID();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), `ataraxia-background-${owner}-`));
  const marker = path.join(root, '.ataraxia-test-owner');
  await fs.writeFile(marker, owner, { flag: 'wx' });
  try {
    const folder = path.join(root, 'external');
    await fs.mkdir(folder);
    const image = path.join(folder, 'sample.png');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
    await fs.writeFile(image, png);
    const store = createGuiBackgroundStore({ directory: path.join(root, 'managed'), fileSystem: fs,
      platform: process.platform, pathApi: createNodePathAdapter().pathApi });
    await store.importFiles([image]);
    const imported = await store.list([]);
    assert.equal(imported.length, 1);
    assert.equal(imported[0].name, 'sample.png');
    const both = await store.list([folder]);
    assert.equal(both.length, 2);
    const url = await store.readImage(both[1].id, [folder]);
    assert.equal(readPngMetadata(Buffer.from(url.split(',')[1], 'base64')).name, 'sample.png');
    await assert.rejects(store.readImage(both[1].id, []));
    await assert.rejects(store.readImage('../private', [folder]));
    const invalid = path.join(folder, 'invalid.png');
    await fs.writeFile(invalid, 'not an image');
    await assert.rejects(store.importFiles([invalid]));
    assert.equal((await store.list([])).length, 1);
    const migrated = createGuiBackgroundStore({ directory: path.join(root, 'migrated'), fileSystem: fs,
      platform: process.platform, pathApi: createNodePathAdapter().pathApi });
    await migrated.migrateLegacy(folder);
    const legacyId = migrated.folderId(image);
    assert.ok((await migrated.list([])).some((entry) => entry.id === legacyId && entry.name === 'sample.png'));
    assert.deepEqual(await fs.readFile(image), png);
    await migrated.migrateLegacy(folder);
  } finally {
    const actual = await fs.realpath(root);
    const temp = await fs.realpath(os.tmpdir());
    async function checkDirectory(directory) {
      for (const name of await fs.readdir(directory)) {
        const item = path.join(directory, name);
        const info = await fs.lstat(item);
        if (info.isSymbolicLink()) throw new Error('Unexpected test link.');
        if (info.isDirectory()) await checkDirectory(item);
      }
    }
    if (!(await fs.lstat(root)).isDirectory() || actual !== path.join(temp, path.basename(root))
        || await fs.readFile(marker, 'utf8') !== owner) throw new Error('Refusing to clean unowned fixture.');
    await checkDirectory(actual);
    await fs.rm(actual, { recursive: true });
  }
});
