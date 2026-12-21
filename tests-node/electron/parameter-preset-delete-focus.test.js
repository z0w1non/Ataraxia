import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('個人Parameter preset削除後は有効なpreset選択欄へfocusする', async () => {
  const [ui, main] = await Promise.all([
    readFile(path.join(repositoryRoot, 'src', 'electron', 'project-ui.js'), 'utf8'),
    readFile(path.join(repositoryRoot, 'src', 'electron', 'main.js'), 'utf8'),
  ]);
  const handler = ui.match(/modelParameterPresetDeleteConfirm\.addEventListener\('click',[\s\S]*?\n\}\);/u)?.[0];
  const presets = await readFile(path.join(repositoryRoot, 'src', 'electron', 'gui-smoke-model-presets.js'), 'utf8');
  assert.ok(handler, '個人Parameter preset削除handlerが必要です');
  assert.match(handler, /restoreModelParameterPresetSelectionFocus = true;[\s\S]*?modelParameterPresetDeleteDialog\.close\(\)/u,
    '削除成功時に選択欄への復帰を予約する必要があります');
  assert.match(ui, /modelParameterPresetDeleteDialog\.addEventListener\('close',[\s\S]*?restoreModelParameterPresetSelectionFocus = false;[\s\S]*?modelParameterPresetSelect\.focus\(\)/u,
    'ダイアログを閉じた後に選択欄へfocusを移す必要があります');
  assert.match(presets, /const presetDeleteFocusReturned = await waitForPresetDeleteFocus\(\);/u,
    '実GUI smokeで削除後focusと選択欄の有効性を確認する必要があります');
  assert.match(main, /modelParameterPresetDeleteFocusReturned: modelSettingsResult\.presetDeleteFocusReturned/u,
    '削除後focusを可視GUI smoke結果へ含める必要があります');
  assert.equal([...main.matchAll(/modelParameterPresetDeleteFocusReturned:/gu)].length, 2,
    '削除後focusを受け入れgateと最終GUI smoke出力の両方へ含める必要があります');
});
