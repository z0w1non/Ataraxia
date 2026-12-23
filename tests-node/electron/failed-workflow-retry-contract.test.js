import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('失敗した最新依頼の再試行は識別子を保持して検証済み基準から再開する', async () => {
  const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8');
  const [ui, bridge, ipc, application] = await Promise.all([
    read('src/electron/project-ui.js'), read('src/electron/preload.cjs'),
    read('src/electron/project-ipc.js'), read('src/application/conversation-workflow-application.js'),
  ]);
  assert.match(ui, /pendingConversationRetry/u);
  assert.match(bridge, /retryRequest/u);
  assert.match(ipc, /retryRequest/u);
  assert.match(application, /retryRequest/u);
  assert.match(ui, /getRecoveryAvailability[\s\S]*?retry\.disabled = availability\?\.canRetry !== true[\s\S]*?renderMenu\(/u);
  assert.match(bridge, /recovery-availability/u);
  assert.match(ipc, /assertTrustedSender\(event\);\s*return conversationWorkflowApplication\.getRecoveryAvailability/u);
});

test('GUI smoke は部分変更の復元と同一依頼の再試行を必須検査に含める', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.ok(main.includes('failedTurnRecoveryVerified'));
  assert.ok(main.includes('missingBaselineRecoveryVerified'));
  assert.ok(report.includes('result.failedTurnRecoveryVerified === true'));
});

test('承認が必要な復旧情報から同じセッションの既存承認画面を開き、選択は自動変更しない', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /evidence\?\.approval_command_id[\s\S]{0,1000}openCommandApprovals/u);
  assert.match(ui, /function openCommandApprovals\(/u);
  assert.match(ui, /let recoverySession;[\s\S]*?recoverySession = \{ \.\.\.selectedSession \}/u);
  assert.match(ui, /connectDialogFocusReturn\(commandApprovalDialog/u);
  assert.doesNotMatch(ui, /\.checked\s*=\s*true[^\n]*approval_command_id/u);
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /commandApprovalRecoveryVerified/u);
});

test('非Reporter失敗の実GUI検査は作成・変更・削除の観測と復元を要求する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /stat\(deletedPath\)[\s\S]{0,700}partialObserved = \[[\s\S]{0,400}modifiedPath[\s\S]{0,200}absent/u);
  assert.match(main, /restored = [\s\S]{0,800}modifiedPath[\s\S]{0,400}deletedPath/u);
  for (const action of ['create', 'modify', 'delete']) {
    assert.match(main, new RegExp(`action: '${action}'`, 'u'));
  }
});

test('承認画面は現在の読込世代の入力だけを表示確認とフォーカスに使う', async () => {
  const ui = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(ui, /CheckboxRows, \{ key: refreshRevision, rows \}/u);
  assert.match(ui, /'data-command-approval-revision': String\(refreshRevision\)/u);
  assert.match(ui, /item\.dataset\.commandApprovalRevision === String\(refreshRevision\)/u);
  assert.match(main, /input\.dataset\.commandApprovalRevision === input\.closest\('fieldset'\)\?\.dataset\.approvalRevision/u);
});

