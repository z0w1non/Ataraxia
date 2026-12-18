import test from 'node:test';
import assert from 'node:assert/strict';
import { localizeStaticDocument } from '../../src/electron/ui-localization.js';

function makeDocument() {
  const controls = ['settings', 'configuration'].map((key) => ({ dataset: { i18n: key }, textContent: '' }));
  const input = { value: '利用者の入力', attributes: { placeholder: '検索する', 'aria-label': '検索する' },
    hasAttribute(key) { return Object.hasOwn(this.attributes, key); },
    getAttribute(key) { return this.attributes[key]; },
    setAttribute(key, value) { this.attributes[key] = value; } };
  const document = { documentElement: {}, body: {},
    querySelectorAll: (selector) => selector === '[data-i18n]' ? controls : [input],
    createTreeWalker: () => ({ nextNode: () => null }) };
  return { document, controls, input };
}

test('設定ラベルの同じ原文をキーで区別し、検索の案内とアクセシブル名だけを翻訳する', () => {
  const ja = { settings: '設定', configuration: '設定', search: '検索する' };
  const en = { settings: 'Settings', configuration: 'Configuration', search: 'Search' };
  for (const [language, target, expected] of [['en', en, ['Settings', 'Configuration', 'Search']],
    ['ja', ja, ['設定', '設定', '検索する']]]) {
    const { document, controls, input } = makeDocument();
    localizeStaticDocument(document, language, ja, target);
    assert.equal(document.documentElement.lang, language);
    assert.deepEqual(controls.map((control) => control.textContent), expected.slice(0, 2));
    assert.equal(input.attributes.placeholder, expected[2]);
    assert.equal(input.attributes['aria-label'], expected[2]);
    assert.equal(input.value, '利用者の入力');
  }
});

test('設定ラベルの翻訳欠落を黙って受け入れない', () => {
  const { document } = makeDocument();
  assert.throws(() => localizeStaticDocument(document, 'en', { settings: '設定', configuration: '設定' },
    { settings: 'Settings' }), /Missing UI translation: configuration/u);
});
