import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuiBackgroundApplication } from '../../src/application/gui-background-application.js';

function fixture() {
  let settings = { image: '', folders: [] };
  const saved = [];
  const store = {
    async list(folders) { return [{ id: 'one', name: 'one.png' }, ...(folders.length ? [{ id: 'two', name: 'two.png' }] : [])]; },
    folderId: (path) => path,
    async importFiles(paths) { assert.deepEqual(paths, ['chosen.png']); },
    async readImage(id) { return `data:image/png;base64,${id}`; },
  };
  const app = createGuiBackgroundApplication({ store, getSettings: () => settings,
    saveSettings: async (value) => { saved.push(value); settings = value; },
    selectFiles: async () => ['chosen.png'], selectFolder: async () => 'folder' });
  return { app, saved };
}

test('背景を取り込み、フォルダを追加して画像を切り替え、解除できる', async () => {
  const { app } = fixture();
  await app.importImages();
  await app.addFolder();
  const state = await app.selectImage('two');
  assert.equal(state.selected, 'two');
  assert.equal(state.dataUrl, 'data:image/png;base64,two');
  assert.equal(state.folders[0].id, 'folder');
  const removed = await app.removeFolder('folder');
  assert.equal(removed.selected, '');
  assert.equal(removed.dataUrl, '');
  assert.equal((await app.selectImage('')).selected, '');
});

test('未登録の画像とフォルダは保存せず拒否する', async () => {
  const { app, saved } = fixture();
  await assert.rejects(app.selectImage('../private'));
  await assert.rejects(app.removeFolder('../private'));
  assert.equal(saved.length, 0);
});
