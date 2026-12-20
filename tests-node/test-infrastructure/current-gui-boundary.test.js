import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

test('現行GUI検証は廃止したWPF移行台帳に依存しない', () => {
  assert.equal(existsSync('docs/LEGACY_WPF_GUIDE.md'), false);
  const smoke = readFileSync('tests-node/run-electron-gui-smoke.js', 'utf8');
  assert.doesNotMatch(smoke, /legacy-wpf|legacy-named-control-evidence/u);
  assert.doesNotMatch(readFileSync('README.md', 'utf8'), /LEGACY_WPF_GUIDE/u);
});
