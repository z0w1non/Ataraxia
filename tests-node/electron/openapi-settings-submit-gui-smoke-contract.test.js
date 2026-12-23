import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('OpenAPI設定の可視smokeは実保存buttonを操作して最終statusを確認する', async () => {
  const source = await readFile(new URL('../../src/electron/gui-smoke-openapi.js', import.meta.url), 'utf8');
  const start = source.indexOf("const settings = document.querySelector('#openapi-settings-json')");
  const end = source.indexOf('return { controlsPresent: true, settingsPanelVisible', start);
  const operation = source.slice(start, end);
  assert.ok(start >= 0 && end > start, 'OpenAPI設定smoke操作を特定してください');
  assert.ok(operation.includes("document.querySelector('#openapi-settings-save')") && operation.includes('settingsSave.click()'),
    'フォーム送信buttonの実click経路を通してください');
  assert.doesNotMatch(operation, /settingsForm.dispatchEvent\(new Event\('submit'/u,
    'submitイベントの手動発火でbutton操作を代替しないでください');
  assert.ok(operation.includes("setValue('#openapi-settings-json', '')")
    && operation.includes('settingsRequiredFieldRejected')
    && operation.includes('statusBeforeEmptySubmit'),
  'required項目の空送信を実buttonから拒否し、保存statusを保持する状態も確認してください');
  const validation = operation.slice(operation.indexOf("setValue('#openapi-settings-json', '')"),
    operation.indexOf("setValue('#openapi-settings-json', JSON.stringify"));
  assert.match(validation, /addEventListener\('invalid'/u, 'ブラウザーの必須入力検証を観測してください');
  assert.match(validation, /addEventListener\('submit'/u, '拒否時に送信が発生しないことを確認してください');
  assert.doesNotMatch(validation, /setTimeout/u, '同期検証に固定待機を使わないでください');
  assert.ok(operation.includes("settingsStatus.textContent === messages['OpenAPI設定を保存しました。']"),
    '操作後の利用者向け保存statusを確認してください');
});
