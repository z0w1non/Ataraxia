import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BackgroundImages, BackgroundFolders } from '../../src/electron/react-background-gallery.js';

test('背景画像の選択状態と探索先の除外名を表示する', () => {
  const images = renderToStaticMarkup(createElement('ul', null, createElement(BackgroundImages, {
    images: [{ id: 'a', name: '画像' }], selected: 'a', onSelect() {},
  })));
  assert.match(images, /aria-pressed="true"/);
  assert.match(images, /aria-label="画像"/);
  const folders = renderToStaticMarkup(createElement('ul', null, createElement(BackgroundFolders, {
    folders: [{ id: 'f', name: '探索先' }], label: (item) => '除外 ' + item.name, onRemove() {},
  })));
  assert.match(folders, /data-icon="remove-directory-reference"/);
  assert.match(folders, /aria-label="除外 探索先"/);
});
