import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const smoke = await readFile(new URL('../run-koboldcpp-process-smoke.js', import.meta.url), 'utf8');

test('KoboldCpp lifecycle smoke verifies a spawned descendant stops with the process tree', () => {
  assert.match(smoke, /spawn\(process\.execPath,[\s\S]{0,360}stdio:'ignore'/u,
    '合成KoboldCpp processから独立して残る子孫processを起動してください');
  assert.match(smoke, /process-tree/u, 'loopback fixtureで子孫processの識別子を照会してください');
  assert.match(smoke, /descendantPid/u, '子孫processのPIDをsmoke結果へ関連付けてください');
  assert.match(smoke, /descendantStopped/u, 'KoboldCpp停止後に子孫processの終了を検査してください');
  assert.match(smoke, /child_descendant_stopped:\s*descendantStopped/u,
    '子孫process終了の結果をCI artifactへ保存してください');
});
