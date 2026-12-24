import test from 'node:test';
import assert from 'node:assert/strict';
import { getGuiSmokeDirectoryName, isOwnedCompactSmokeTemporaryRoot } from '../../src/platform/gui-smoke-directory.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import path from 'node:path';

test('所有された短縮一時領域だけ固定名を使い通常の検証名を維持する', () => {
  const id = 'a'.repeat(32);
  assert.equal(getGuiSmokeDirectoryName(id, { compact: true, ownedTemporaryRoot: true }), 'g');
  assert.equal(getGuiSmokeDirectoryName(id, { compact: true, ownedTemporaryRoot: false }), 'g-' + id);
  assert.equal(getGuiSmokeDirectoryName(id, {}), 'ataraxia-electron-smoke-' + id);
  assert.throws(() => getGuiSmokeDirectoryName('../outside', { compact: true }), TypeError);
});

test('短縮領域は外側の所有マーカーと実パスを照合する', () => {
  const owned = createTestUserDataEnvironment(process.cwd(), {}, { compact: true });
  try {
    assert.equal(isOwnedCompactSmokeTemporaryRoot(path.join(owned.root, 't')), true);
    assert.equal(isOwnedCompactSmokeTemporaryRoot(owned.root), false);
    assert.equal(isOwnedCompactSmokeTemporaryRoot(path.join(owned.root, 'missing')), false);
  } finally { owned.cleanup(); }
});

test('短縮GUI領域は指定された合成親配下に作成し所有確認後に清掃する', () => {
  const parent = createTestUserDataEnvironment(process.cwd(), {}, { compact: true });
  try {
    const child = createTestUserDataEnvironment(process.cwd(), {}, { compact: true, temporaryParent: parent.root });
    try {
      assert.equal(path.dirname(child.root), parent.root);
      assert.equal(isOwnedCompactSmokeTemporaryRoot(child.env.TEMP), true);
    } finally { child.cleanup(); }
    assert.throws(() => createTestUserDataEnvironment(process.cwd(), {}, { temporaryParent: parent.root }));
  } finally { parent.cleanup(); }
});
