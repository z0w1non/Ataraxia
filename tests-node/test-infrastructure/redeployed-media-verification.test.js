import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('ComfyUI 起動診断は明示実行と所有領域を要求する', async () => {
  const source = await readFile(new URL('../../scripts/verify-comfy-readiness.js', import.meta.url), 'utf8');
  assert.match(source, /process\.argv\[2\] !== '--run-local'/u);
  assert.match(source, /createTestUserDataEnvironment\(process\.cwd\(\)\)/u);
  assert.match(source, /if \(handle\) await port\.stop\(handle\)/u);
  assert.match(source, /isolated\.cleanup\(\)/u);
  assert.match(source, /authorize: async \(\) => false/u);
});

test('再配備メディア検証は明示実行と容量検査を要求し取得を許可しない', async () => {
  const source = await readFile(new URL('../../scripts/verify-redeployed-media.js', import.meta.url), 'utf8');
  assert.match(source, /process\.argv\[3\] !== '--run'/u);
  assert.match(source, /capacity\.status !== 'available'/u);
  assert.match(source, /authorize: async \(\) => false/u);
  assert.match(source, /try \{ await manager\.close\(\); \} finally \{ isolated\.cleanup\(\); \}/u);
});

test('背景の実検証は所有領域の Electron を非表示で起動し終了後に清掃する', async () => {
  const source = await readFile(new URL('../../scripts/verify-redeployed-background.cjs', import.meta.url), 'utf8');
  assert.match(source, /app\.setPath\('userData', process\.env\.ATARAXIA_VERIFY_ELECTRON_DATA\)/u);
  assert.match(source, /windowsHide: true/u);
  assert.match(source, /child\.once\('exit'/u);
  assert.match(source, /finally \{ isolated\.cleanup\(\); \}/u);
});
