import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('GUI smoke診断時はElectronの段階ログを親プロセスへ逐次転送する', async () => {
  const source = await readFile(new URL('../run-electron-gui-smoke.js', import.meta.url), 'utf8');
  assert.match(source, /ATARAXIA_STREAM_GUI_SMOKE_TRACE/u,
    '環境変数でGUI smokeの段階ログを親プロセスへ逐次転送できるようにしてください');
  assert.match(source, /child\.stdout[\s\S]{0,300}process\.stdout\.write\(chunk\)/u,
    'ログを受信した時点でstdoutへ転送してください');
});
