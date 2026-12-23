import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('セッション固定操作は固定状態に応じた専用SVGを使用する', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const css = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(ui, /flag === 'pinned' \? \(value \? 'pin' : 'unpin'\)/u);
  for (const icon of ['pin', 'unpin']) {
    const svg = await readFile(new URL(`../../assets/ui-icons/${icon}.svg`, import.meta.url), 'utf8');
    assert.match(svg, /<svg[^>]*viewBox=/u);
    assert.ok(css.includes(`button[data-icon="${icon}"]::before { mask-image: url("../../assets/ui-icons/${icon}.svg")`));
  }
  assert.match(ui, /translate\(label\), \{ 'data-session-flag': flag/u, 'メニューでは操作名も確認できる');
});
