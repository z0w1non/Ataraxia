import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('UTF-8 import Domainは共通TextDecoderを使いNode専用utilへ依存しない', async () => {
  assert.equal(typeof TextDecoder, 'function');
  assert.throws(() => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.of(0xc3)), TypeError);
  for (const file of ['agent-profile-import.js', 'knowledge-note-import.js']) {
    const source = await readFile(new URL(`../../src/domain/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /node:util/u, `${file} should use the shared Web TextDecoder`);
  }
});
