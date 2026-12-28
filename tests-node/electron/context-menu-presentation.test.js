import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (name) => readFile(new URL('../../' + name, import.meta.url), 'utf8');

test('コンテキストメニューのサブ要素と選択欄は共通の外周を使う', async () => {
  const css = await read('src/electron/styles.css');
  assert.match(css, /\.session-submenu-trigger::after\s*\{[^}]*mask-image:[^}]*chevron-right\.svg/su);
  assert.match(css, /\.session-submenu-trigger\s*\{[^}]*justify-content:\s*space-between/su);
  assert.match(css, /\.project-context-menu\[popover\] \.context-submenu-items > select\.ui-select\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent/su);
});

test('依頼操作と背景の探索設定は同じ領域に配置し探索先の除外は専用アイコンを使う', async () => {
  const html = await read('src/electron/index.html');
  const tools = html.match(/id="conversation-composer-tools"[\s\S]*?<\/div>/u)?.[0];
  assert.match(tools, /id="prompt-inspection-open"/u);
  assert.ok(html.indexOf('class="settings-group ui-group background-directory-group"') < html.indexOf('id="gui-background-images"'));
  for (const [id, icon] of [['gui-background-add-folder', 'folder-add'], ['koboldcpp-model-file-directory-add', 'folder-add'],
    ['koboldcpp-transcription-model-directory-add', 'transcription-folder-add'], ['koboldcpp-embedding-model-directory-add', 'embedding-folder-add']]) {
    assert.match(html, new RegExp(`id="${id}"[^>]*data-icon="${icon}"[^>]*>探索ディレクトリを追加`, 'u'));
  }
  assert.match(await read('src/electron/react-model-directories.js'), /icon: 'remove-directory-reference'/u);
  assert.match(await read('src/electron/react-background-gallery.js'), /icon: 'remove-directory-reference'/u);
});
