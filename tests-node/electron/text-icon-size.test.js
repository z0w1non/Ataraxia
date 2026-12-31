import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
const rule = selector => {
  const start = styles.indexOf(selector + ' {');
  assert.notEqual(start, -1, selector);
  return styles.slice(start, styles.indexOf('}', start));
};

test('文字に添える表示アイコンは文字サイズに連動する', () => {
  assert.match(styles, /--text-icon-size:\s*1em/);
  for (const selector of ['.model-directory-standard::before', '.session-classification-control::before',
    'summary.ui-disclosure-trigger[data-role-icon] > .role-heading-icon']) {
    const block = rule(selector);
    assert.match(block, /width:\s*var\(--text-icon-size\)/);
    assert.match(block, /height:\s*var\(--text-icon-size\)/);
  }
  assert.match(rule('.icon-button[data-icon]::before'), /var\(--icon-size\)/);
});
