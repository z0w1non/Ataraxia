import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInterfaceLocaleName } from '../../src/domain/interface-language.js';

test('GUI設定言語を対応するロケール名へ解決する', () => {
  assert.equal(resolveInterfaceLocaleName('Japanese'), 'ja');
  assert.equal(resolveInterfaceLocaleName('English'), 'en');
});

test('未対応のGUI言語を無言で別言語へ置換しない', () => {
  assert.throws(() => resolveInterfaceLocaleName('French'), /interface_language/);
  assert.throws(() => resolveInterfaceLocaleName(undefined), /interface_language/);
});
