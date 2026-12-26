import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('型検査と画面試験の入口は固定依存と所有領域を使用する', async () => {
  const read = (name) => readFile(new URL('../../' + name, import.meta.url), 'utf8');
  const [evaluation, build, tests, ui, electron] = await Promise.all([
    'scripts/evaluate-language-and-ui-trials.js', 'scripts/verify-typescript-build.js',
    'scripts/run-typescript-tests.js', 'scripts/trials/run-ui-trial.js', 'scripts/trials/ui-trial-electron.cjs',
  ].map(read));
  assert.match(evaluation, /node_modules\/typescript\/bin\/tsc/u);
  assert.match(build, /createTestUserDataEnvironment/u);
  assert.match(build, /finally \{ isolated\.cleanup\(\); \}/u);
  assert.match(tests, /--experimental-strip-types/u);
  assert.match(ui, /createTestUserDataEnvironment/u);
  assert.match(ui, /isolated\.cleanup\(\)/u);
  assert.match(electron, /Invalid trial ownership/u);
  assert.match(electron, /setWindowOpenHandler/u);
});
