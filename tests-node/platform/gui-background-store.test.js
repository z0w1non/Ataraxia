import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createGuiBackgroundStore } from '../../src/platform/gui-background-store.js';

test('背景の取り込みと追加フォルダを分離し、登録外の画像を読み取らない', async () => {
  const owner = randomUUID();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), `ataraxia-background-${owner}-`));
  const marker = path.join(root, '.ataraxia-test-owner');
  await fs.writeFile(marker, owner, { flag: 'wx' });
  try {
    const folder = path.join(root, 'external');
    await fs.mkdir(folder);
    const image = path.join(folder, 'sample.png');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aX9kAAAAASUVORK5CYII=', 'base64');
    await fs.writeFile(image, png);
    const store = createGuiBackgroundStore({ directory: path.join(root, 'managed'), fileSystem: fs });
    await store.importFiles([image]);
    const imported = await store.list([]);
    assert.equal(imported.length, 1);
    assert.equal(imported[0].name, 'sample.png');
    const both = await store.list([folder]);
    assert.equal(both.length, 2);
    assert.equal(await store.readImage(both[1].id, [folder]), `data:image/png;base64,${png.toString('base64')}`);
    await assert.rejects(store.readImage(both[1].id, []));
    await assert.rejects(store.readImage('../private', [folder]));
    const invalid = path.join(folder, 'invalid.png');
    await fs.writeFile(invalid, 'not an image');
    await assert.rejects(store.importFiles([invalid]));
    assert.equal((await store.list([])).length, 1);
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
