import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [renderer, html, staticEnglish] = await Promise.all([
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../locales/electron-ui-static-en.json', import.meta.url), 'utf8'),
]);

test('ウィンドウショートカットはComposer以外のフォーム入力を横取りしない', () => {
  assert.match(renderer, /const composerTarget = target === conversationRequest \|\| target === document\.querySelector\('#expanded-composer-editor'\);\s*if \(shouldSuppressWindowShortcut\(target, \{ composerTarget \}\)\) return;/u,
    'Composerの書式・送信操作を保ち、テキスト編集欄への割込みを抑止してください');
  assert.match(renderer, /if \(event\.defaultPrevented \|\| event\.isComposing \|\| document\.querySelector\('dialog\[open\]'\)\) return;/u,
    'IME変換中とdialog表示中の既存抑止を維持してください');
});

test('キーボード案内はCtrl+KのComposer例外とフォーム入力中の抑止を説明する', () => {
  const help = html.match(/<p id="keyboard-shortcuts-help">([^<]+)<\/p>/u)?.[1] ?? '';
  const english = JSON.parse(staticEnglish);
  assert.match(help, /Ctrl\+Kでセッション検索（依頼欄ではインラインコード）/u);
  assert.match(help, /ウィンドウ操作は依頼欄と検索欄で有効、ほかのフォーム入力中は無効/u);
  assert.ok(english[help]?.includes('Window shortcuts work in the request and search fields'),
    '英語localeにも実際の入力コンテキスト別の動作を説明してください');
});
