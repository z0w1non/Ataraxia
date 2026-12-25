import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const sourceFiles = ['project-ui.js', 'mcp-ui.js', 'openapi-ui.js', 'react-model-parameter-inputs.js'];
const sources = await Promise.all(sourceFiles.map((name) => readFile(new URL(`../../src/electron/${name}`, import.meta.url), 'utf8')));

test('HTML操作要素は要素型に対応するAtaraxiaコントロールクラスを持つ', () => {
  const requiredClass = new Map([
    ['button', 'ui-button'], ['input', 'ui-input'], ['select', 'ui-select'],
    ['textarea', 'ui-textarea'], ['dialog', 'ui-dialog'], ['fieldset', 'ui-group'],
  ]);
  for (const [tag, className] of requiredClass) {
    for (const match of html.matchAll(new RegExp(`<${tag}\\b([^>]*)>`, 'giu'))) {
      assert.match(match[1], new RegExp(`\\b${className}\\b`, 'u'),
        `<${tag}>に.${className}を付けてください`);
    }
  }
  assert.match(html, /<span id="koboldcpp-connection-indicator" class="ui-status-indicator"/u,
    '接続状態は色と意味を共有するstatus要素として表してください');
});

test('動的な操作はReact描画とネイティブダイアログの境界を使う', () => {
  for (const [index, source] of sources.entries()) {
    assert.doesNotMatch(source, /\bnew\s+Option\s*\(/u, '選択肢も共有コントロール生成Adapterを経由してください');
    assert.doesNotMatch(source, /document\.createElement\('(button|input|select|textarea|dialog|fieldset)'\)/u,
      '操作要素を直接生成せず、共通クラスを設定するAdapterを使ってください');
    if (sourceFiles[index] === 'react-model-parameter-inputs.js') {
      for (const token of ['UiButton', 'ui-button', 'ui-input', 'ui-label']) assert.ok(source.includes(token), token);
      continue;
    }
    if (['mcp-ui.js', 'openapi-ui.js'].includes(sourceFiles[index])) {
      assert.match(source, /createReactOptionsRenderer/u, '選択肢は共通のReact描画を使う');
      assert.doesNotMatch(source, /createUiControlElement/u);
      continue;
    }
    assert.match(source, /createUiDialog/u,
      '動的コントロールを生成するモジュールは共有Adapterを使ってください');
  }
});

test('共通コントロール層は名前付き寸法トークンと要素・クラス組のスタイルを持つ', () => {
  for (const token of ['--control-height', '--control-radius', '--control-padding-inline', '--control-padding-block']) {
    assert.match(css, new RegExp(`${token}\\s*:`, 'u'), `${token}をカタログに定義してください`);
  }
  for (const selector of ['button.ui-button', 'input.ui-input', 'select.ui-select', 'textarea.ui-textarea',
    'dialog.ui-dialog', 'fieldset.ui-group']) {
    assert.ok(css.includes(selector), `${selector}の既定スタイルを定義してください`);
  }
});

test('浮動面の影は共通トークンを参照し、非表示状態だけ影を解除する', () => {
  const root = css.slice(0, css.indexOf('}'));
  const tokens = ['dialog', 'popover', 'notification', 'tooltip', 'subtle'];
  for (const token of tokens) assert.match(root, new RegExp(`--shadow-${token}\\s*:`, 'u'));
  const shadows = [...css.matchAll(/\bbox-shadow\s*:\s*([^;]+);/gu)].map(match => match[1].trim());
  assert.ok(shadows.length >= tokens.length);
  for (const value of shadows) {
    assert.ok(/^none(?:\s*!important)?$/u.test(value) || tokens.some(token => value === `var(--shadow-${token})`), value);
  }
});

test('共通コントロールの余白は少し詰めつつ操作領域の高さを保つ', () => {
  const expectedTokens = new Map([
    ['--control-padding-inline', '1.125rem'],
    ['--control-padding-block', '0.45rem'],
    ['--control-input-padding-inline', '0.7rem'],
    ['--control-textarea-padding', '0.7rem'],
    ['--control-group-padding', '0.9rem'],
    ['--control-dialog-padding', '1.125rem'],
  ]);
  for (const [token, value] of expectedTokens) {
    assert.match(css, new RegExp(`${token}\\s*:\\s*${value.replace('.', '\\.')}\\s*;`, 'u'),
      `${token}を${value}に揃えて共通余白を少し縮小してください`);
  }
  assert.match(css, /--control-height:\s*2\.75rem/u,
    '余白を縮めてもボタン・入力欄の最小操作高44pxは維持してください');
  assert.match(css, /button\.ui-button\.icon-button\s*\{[^}]*padding:\s*0\s*;/u,
    'アイコンボタン固有のゼロ余白は維持してください');
});

test('チェックボックス、ラジオ、範囲入力はテキスト入力の最小高さを継承しない', () => {
  assert.match(css, /input\.ui-input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="range"\]\)[\s\S]{0,300}min-height:\s*var\(--control-height\)/u);
  assert.doesNotMatch(css, /button\.ui-button,\s*input\.ui-input,\s*select\.ui-select,\s*textarea\.ui-textarea\s*\{[^}]*min-height:\s*var\(--control-height\)/u);
});

test('ダイアログAdapterはネイティブのdialogに共通クラスを付ける', async () => {
  const { createUiDialog } = await import('../../src/electron/ui-control-catalog.js');
  const element = { classList: { values: [], add(value) { this.values.push(value); } } };
  const documentRef = { createElement(name) { assert.equal(name, 'dialog'); return element; } };
  assert.equal(createUiDialog(documentRef), element);
  assert.deepEqual(element.classList.values, ['ui-dialog']);
  assert.throws(() => createUiDialog(null), TypeError);
});
