import test from 'node:test';
import assert from 'node:assert/strict';
import { collectStyleOverrides } from '../../scripts/audit-style-overrides.js';

test('操作部品の外観規則をコメントと関数内の区切りを保って抽出する', () => {
  const rules = collectStyleOverrides('/* { */ button.ui-button { color: var(--text, rgb(0 0 0)); } '
    + '.panel { display: grid; } @media (width < 40rem) { .panel input.ui-input { padding: 1rem; } }');
  assert.equal(rules.length, 2);
  assert.equal(rules[0].selector, 'button.ui-button');
  assert.match(rules[0].declarations, /rgb\(0 0 0\)/u);
  assert.deepEqual(rules[1].context, ['@media (width < 40rem)']);
  assert.equal(rules[1].selector, '.panel input.ui-input');
});

test('引用文字列と描画用アニメーションを操作部品の規則に含めない', () => {
  const rules = collectStyleOverrides('@keyframes spin { from { color: red; } } '
    + '.icon-button::before { content: "button {"; } button:hover { background: url("a;b"); }');
  assert.equal(rules.length, 1);
  assert.equal(rules[0].selector, 'button:hover');
});
