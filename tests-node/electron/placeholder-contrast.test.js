import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('inputとtextareaのplaceholderはテーマ意味色と完全不透明度を使う', async () => {
  const styles = await readFile(new URL('../../src/electron/styles.css', import.meta.url), 'utf8');
  assert.match(styles, /input\.ui-input::placeholder,\s*textarea\.ui-textarea::placeholder\s*\{[^}]*color:\s*var\(--secondary-text/u);
  assert.match(styles, /input\.ui-input::placeholder,\s*textarea\.ui-textarea::placeholder\s*\{[^}]*opacity:\s*1/u);
});
