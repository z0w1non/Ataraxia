import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
const registration = source.match(/commandApprovalForm\.addEventListener\('submit',\s*(async \(event\) => \{[\s\S]*?\n\})\);/u);
assert.ok(registration, '実Rendererのコマンド承認保存イベントを抽出できること');

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((accept, decline) => { resolve = accept; reject = decline; });
  return { promise, resolve, reject };
}

async function runStaleSave(outcome) {
  const pending = deferred();
  const calls = [];
  const selectedSession = { projectName: 'Project A', id: 'session-a' };
  const commandApprovalStatus = { textContent: '' };
  const commandApprovalList = { disabled: false, querySelectorAll: () => [{ checked: true, value: 'command-a' }] };
  const commandApprovalSave = { disabled: false };
  const sandbox = {
    selectedSession,
    commandApprovalTarget: { projectName: 'Project A', sessionId: 'session-a' },
    commandApprovalRecovery: undefined,
    commandApprovalRefreshRevision: 8,
    sessionSelectionRevision: 3,
    commandApprovalForm: {},
    commandApprovalList,
    commandApprovalSave,
    commandApprovalStatus,
    isSessionWorkflowActive: () => false,
    translate: (text) => text,
    window: { ataraxia: { sessions: { updateCommandApprovals: (...args) => { calls.push(args); return pending.promise; } } } },
  };
  vm.runInNewContext(`globalThis.submit = ${registration[1]};`, sandbox);
  const submission = sandbox.submit({ preventDefault() {} });
  sandbox.selectedSession = { projectName: 'Project B', id: 'session-b' };
  sandbox.commandApprovalTarget = { projectName: 'Project B', sessionId: 'session-b' };
  sandbox.commandApprovalRefreshRevision += 1;
  sandbox.sessionSelectionRevision += 1;
  commandApprovalStatus.textContent = 'Project Bの承認を読み込み中';
  commandApprovalList.disabled = true;
  commandApprovalSave.disabled = true;
  if (outcome === 'resolve') pending.resolve();
  else pending.reject(new Error('synthetic save failure'));
  await submission;
  return { calls, commandApprovalStatus, commandApprovalList, commandApprovalSave };
}

test('古いSessionのコマンド承認保存は新しい選択のstatusとbusy状態を変更しない', async () => {
  for (const outcome of ['resolve', 'reject']) {
    const result = await runStaleSave(outcome);
    assert.equal(JSON.stringify(result.calls), JSON.stringify([['Project A', 'session-a', ['command-a']]]));
    assert.equal(result.commandApprovalStatus.textContent, 'Project Bの承認を読み込み中', outcome);
    assert.equal(result.commandApprovalList.disabled, true, outcome);
    assert.equal(result.commandApprovalSave.disabled, true, outcome);
  }
});
