import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [html, css, renderer] = await Promise.all([
  readFile(new URL('../../src/electron/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8'),
  readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8'),
]);

test('狭いdialogでモデル比較checkboxを縮退させず、全幅のlabelで選べる', () => {
  assert.match(html, /id="model-comparison-profiles"/u);
  assert.match(renderer, /checkbox\.type = 'checkbox'[\s\S]{0,500}?label\.append\(checkbox, text\)/u);
  const profileRule = css.match(/#model-comparison-profiles label\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(profileRule, /display:\s*grid/u);
  assert.match(profileRule, /grid-template-columns:\s*[^;]*minmax\(0,\s*1fr\)/u);
  assert.match(profileRule, /min-height:\s*44px/u);
  const sharedCheckboxRule = css.match(/input\[type="checkbox"\]\s*\{([^}]+)\}/u)?.[1] ?? '';
  assert.match(sharedCheckboxRule, /width:\s*1\.25rem/u,
    'モデル比較の選択欄も個別上書きでなく共有checkbox寸法を使ってください');
});
