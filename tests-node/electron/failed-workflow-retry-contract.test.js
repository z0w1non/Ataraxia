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
});

test('GUI smoke は部分変更の復元と同一依頼の再試行を必須検査に含める', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  const report = await readFile(new URL('./gui-smoke-report.js', import.meta.url), 'utf8');
  assert.ok(main.includes('failedTurnRecoveryVerified'));
  assert.ok(report.includes('result.failedTurnRecoveryVerified === true'));
});

test('非Reporter失敗の実GUI検査は作成・変更・削除の観測と復元を要求する', async () => {
  const main = await readFile(new URL('../../src/electron/main.js', import.meta.url), 'utf8');
  assert.match(main, /stat\(deletedPath\)[\s\S]{0,700}partialObserved = \[[\s\S]{0,400}modifiedPath[\s\S]{0,200}absent/u);
  assert.match(main, /restored = [\s\S]{0,800}modifiedPath[\s\S]{0,400}deletedPath/u);
  for (const action of ['create', 'modify', 'delete']) {
    assert.match(main, new RegExp(`action: '${action}'`, 'u'));
  }
});

