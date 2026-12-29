import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { connectWorkspaceMediaSettings, workspaceMediaFields } from '../../src/electron/workspace-media-settings.js';

class Element extends EventTarget {
  constructor(tagName = 'DIV', value = '') { super(); this.tagName = tagName; this.value = value; this.children = []; }
  cloneNode() { return new Element(this.tagName, this.value); }
  removeAttribute() {}
  matches() { return this.disabled === true; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
}

test('詳細パネルは専用画面の入力と双方向に同期しメディア切替で購読を解放する', () => {
  const elements = new Map([
    ['workspace-media-settings', new Element()], ['workspace-media-kind', new Element('SELECT', 'image')],
    ['workspace-media-fields', new Element()], ['workspace-media-open', new Element()],
    ['generated-image-width', new Element('INPUT', '768')], ['generated-image-series', Object.assign(new Element('INPUT', 'on'),
      { type: 'checkbox', checked: false })], ['video-generation-frames', new Element('INPUT', '17')],
  ]);
  const document = {
    getElementById: id => elements.get(id),
    querySelector(selector) {
      if (selector.startsWith('label[for=')) return { textContent: '設定' };
      return elements.get(selector.slice(1));
    },
    createElement: tag => new Element(tag.toUpperCase()),
  };
  let opened, disconnected = 0;
  const dispose = connectWorkspaceMediaSettings({ document, open: source => { opened = source; },
    observe: () => ({ observe() {}, disconnect() { disconnected++; } }) });
  const source = elements.get('generated-image-width'), fields = elements.get('workspace-media-fields');
  const mirror = fields.children[0].children[1];
  mirror.value = '800'; mirror.dispatchEvent(new Event('input')); assert.equal(source.value, '800');
  source.value = '1024'; source.dispatchEvent(new Event('change')); assert.equal(mirror.value, '1024');
  const series = elements.get('generated-image-series'), seriesMirror = fields.children[1].children[1];
  seriesMirror.checked = true; seriesMirror.dispatchEvent(new Event('change')); assert.equal(series.checked, true);
  series.checked = false; series.dispatchEvent(new Event('change')); assert.equal(seriesMirror.checked, false);
  elements.get('workspace-media-open').dispatchEvent(new Event('click')); assert.equal(opened, source);
  const kind = elements.get('workspace-media-kind'); kind.value = 'video'; kind.dispatchEvent(new Event('change'));
  assert.equal(disconnected, 2); assert.equal(fields.children[0].children[1].value, '17');
  dispose(); assert.equal(disconnected, 3);
});

test('詳細パネルに画像と音声の品質評価上限を表示できる', () => {
  const html = readFileSync(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
  for (const [kind, prefix] of [['image', 'generated-image'], ['speech', 'speech']]) {
    for (const suffix of ['attempts', 'seconds', 'resources']) {
      const id = `${prefix}-quality-${suffix}`;
      assert.ok(workspaceMediaFields[kind].includes(id), id);
      assert.ok(html.includes(`id="${id}"`) && html.includes(`for="${id}"`), id);
    }
  }
});

test('詳細パネルは楽曲パートと動画参照の設定を含む', () => {
  for (const id of ['music-part', 'music-vocal', 'music-score']) assert.ok(workspaceMediaFields.music.includes(id));
  for (const id of ['video-generation-lip-sync', 'video-generation-image', 'video-generation-end-image']) {
    assert.ok(workspaceMediaFields.video.includes(id));
  }
});
