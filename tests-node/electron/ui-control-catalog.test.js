import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8');
const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const sourceFiles = ['project-ui.js', 'mcp-ui.js', 'openapi-ui.js', 'model-parameter-fields.js'];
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

test('動的に作るHTML操作要素は共有コントロール生成Adapterを経由する', () => {
  for (const source of sources) {
    assert.doesNotMatch(source, /document\.createElement\('(button|input|select|textarea|dialog|fieldset)'\)/u,
      '操作要素を直接生成せず、共通クラスを設定するAdapterを使ってください');
    assert.match(source, /createUiControlElement/u,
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

test('チェックボックス、ラジオ、範囲入力はテキスト入力の最小高さを継承しない', () => {
  assert.match(css, /input\.ui-input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\):not\(\[type="range"\]\)[\s\S]{0,300}min-height:\s*var\(--control-height\)/u);
  assert.doesNotMatch(css, /button\.ui-button,\s*input\.ui-input,\s*select\.ui-select,\s*textarea\.ui-textarea\s*\{[^}]*min-height:\s*var\(--control-height\)/u);
});

test('共有コントロールAdapterは要素の意味を維持し、適切なクラスを付ける', async () => {
  const { createUiControlElement } = await import('../../src/electron/ui-control-catalog.js');
  for (const [tagName, expectedClass] of [['button', 'ui-button'], ['input', 'ui-input'], ['select', 'ui-select'],
    ['textarea', 'ui-textarea'], ['dialog', 'ui-dialog'], ['fieldset', 'ui-group']]) {
    const element = { tagName: tagName.toUpperCase(), classList: { values: [], add(value) { this.values.push(value); } } };
    const documentRef = { createElement(name) { assert.equal(name, tagName); return element; } };
    assert.equal(createUiControlElement(documentRef, tagName), element);
    assert.ok(element.classList.values.includes(expectedClass));
  }
  assert.throws(() => createUiControlElement({ createElement() { throw new Error('must not create'); } }, 'script'), /unsupported|control|element/iu);
});
