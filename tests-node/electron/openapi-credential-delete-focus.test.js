import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('OpenAPI資格情報を削除した後は無効化される起点ボタンではなく有効な認証スキーム欄へフォーカスする', async () => {
  const source = await readFile(path.join(repositoryRoot, 'src', 'electron', 'openapi-ui.js'), 'utf8');
  const deleteHandler = source.match(/deleteConfirm\.addEventListener\('click',[\s\S]*?\n  \}\);/u)?.[0];
  assert.ok(deleteHandler, '資格情報削除の操作ハンドラーが必要です');
  const openHandler = source.match(/credentialDelete\.addEventListener\('click',[\s\S]*?\n  \}\);/u)?.[0];
  assert.ok(openHandler, '資格情報削除dialogを開く操作ハンドラーが必要です');
  assert.match(openHandler, /deleteDialog\.showModal\(\);\s*deleteCancel\.focus\(\);/u,
    '破壊的操作dialogでは表示直後にキャンセルへフォーカスする必要があります');
  assert.ok(deleteHandler.indexOf('deleteDialog.close()') < deleteHandler.indexOf('await refreshCredentialStatus()'),
    'ダイアログを閉じてから削除後の状態を再取得する必要があります');
  assert.match(deleteHandler, /await refreshCredentialStatus\(\);\s*if \(deleted\) schemeInput\.focus\(\);/u,
    '削除成功後の状態更新後に有効な認証スキーム入力へフォーカスを移す必要があります');
});
