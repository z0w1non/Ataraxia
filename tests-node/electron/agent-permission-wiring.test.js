import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerAgentPermissionIpc } from '../../src/electron/agent-permission-ipc.js';
import { proposePermissionFromDraft, applyPermissionPreset, permissionChanges } from '../../src/electron/agent-permission-ui.js';

test('Electron の実行経路には権限判定を必ず注入する', async () => {
  const source = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(source, /agentPermissions = createAgentPermissionApplication\(\{/u);
  assert.match(source, /workspaceExecutionDependencies = \{\s*agentPermissions,/u);
  assert.match(source, /createWorkspaceExecutionApplication\(workspaceExecutionDependencies\)/u);
  assert.match(source, /createTemporaryWorkspaceExecution\(\{[\s\S]{0,250}dependencies: workspaceExecutionDependencies/u);
  assert.match(source, /registerAgentPermissionIpc\(\{\s*ipcMain, settings: agentPermissionSettings/u);
});

test('権限 IPC はメイン画面以外からの保存と承認を拒否する', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (name, handler) => handlers.set(name, handler), removeHandler: name => handlers.delete(name) };
  const window = { webContents: { id: 1, getURL: () => 'file:///app' } };
  let calls = 0;
  const settings = new Proxy({}, { get: () => () => ++calls });
  const dispose = registerAgentPermissionIpc({ ipcMain, settings, getMainWindow: () => window });
  for (const name of ['save', 'approve', 'revoke']) {
    const handler = handlers.get('ataraxia:agent-permissions:' + name);
    await assert.rejects(handler({ sender: { id: 2 }, senderFrame: { url: 'file:///app', parent: null } }),
      { code: 'IPC_UNTRUSTED_SENDER' });
    await assert.rejects(handler({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: {} } }),
      { code: 'IPC_UNTRUSTED_SENDER' });
    await handler({ sender: { id: 1 }, senderFrame: { url: 'file:///app', parent: null } });
  }
  assert.equal(calls, 3);
  dispose(); assert.equal(handlers.size, 0);
});

test('会話は一意な操作の候補だけを作り、プリセットはロックと例外を保持する', () => {
  assert.deepEqual(proposePermissionFromDraft('ファイル編集を確認に変更して'), { operation: 'file.edit', decision: 'confirm' });
  assert.equal(proposePermissionFromDraft('権限変更を許可に変更して'), null);
  assert.equal(proposePermissionFromDraft('ファイル編集とファイル削除を許可に変更して'), null);
  const before = { rules: [{ operation: 'file.edit', decision: 'deny', locked: true },
    { operation: 'file.read', decision: 'deny', extension: '.env' }] };
  const after = applyPermissionPreset(before, { rules: [{ operation: 'file.edit', decision: 'allow' },
    { operation: 'file.read', decision: 'allow' }] });
  assert.equal(after.rules.find(rule => rule.operation === 'file.edit').decision, 'deny');
  assert.ok(after.rules.some(rule => rule.extension === '.env'));
  assert.equal(permissionChanges(before, after).length, 1);
});
