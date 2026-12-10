import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('GUI smokeは失敗終了を報告する前に専用user-data startup logとChromium logを回収する', async () => {
  const source = await readFile(path.join(root, 'tests-node/run-electron-gui-smoke.js'), 'utf8');
  const startupRead = source.indexOf("path.join(userDataDirectory, 'logs', 'ataraxia-startup.jsonl')");
  const failureFormat = source.indexOf('formatElectronSmokeFailure({', source.indexOf('if (childExit.code !== 0)'));
  assert.ok(startupRead >= 0 && failureFormat > startupRead,
    '終了codeのエラー化より前に専用user-dataのstartup logを読む必要があります');
  assert.match(source.slice(failureFormat, failureFormat + 300), /startupLog/u);
  const chromiumRead = source.indexOf('readFile(chromiumLogPath', source.indexOf('if (childExit.code !== 0)') - 500);
  assert.ok(chromiumRead >= 0 && failureFormat > chromiumRead,
    '終了codeのエラー化より前にChromium logを読む必要があります');
});
