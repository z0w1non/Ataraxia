import test from 'node:test';
import assert from 'node:assert/strict';
import { createJsonRepairDialogAdapter } from '../../src/electron/json-repair-dialog-adapter.js';

test('repair approval uses Electron native dialog with cancel focused and only proposal metadata', async () => {
  let invocation;
  const adapter = createJsonRepairDialogAdapter({
    dialog: { showMessageBox: async (...args) => { invocation = args; return { response: 0 }; } },
    getMainWindow: () => ({ id: 7 }),
  });
  const proposal = { path: 'C:/user/config.json', problem: 'invalid_utf8', recovered: ['enabled'], defaulted: ['label'],
    backup_path: 'C:/user/config.json.corrupt.bak' };
  assert.equal(await adapter.requestApproval(proposal), true);
  assert.equal(invocation[0].id, 7);
  assert.deepEqual(invocation[1], {
    type: 'warning', title: 'JSON ファイルの修復',
    message: 'JSON ファイルの破損が見つかりました。修復を承認しますか？',
    detail: '検出した問題: UTF-8文字コードの破損\n対象: C:/user/config.json\n保持できる項目: enabled\n既定値で補う項目: label\n修復前バックアップ: C:/user/config.json.corrupt.bak\n完全に復元できない値は失われる場合があります。',
    buttons: ['修復する', 'キャンセル'], defaultId: 1, cancelId: 1, noLink: true,
  });
});

test('repair dialog can be shown before a BrowserWindow and decline leaves approval false', async () => {
  let options;
  const adapter = createJsonRepairDialogAdapter({
    dialog: { showMessageBox: async (value) => { options = value; return { response: 1 }; } },
    getMainWindow: () => undefined,
  });
  assert.equal(await adapter.requestApproval({ path: 'user.json', problem: 'invalid_json', recovered: [], defaulted: [], backup_path: 'backup' }), false);
  assert.equal(options.defaultId, 1);
  assert.equal(options.cancelId, 1);
});
