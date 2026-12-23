import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createWorkflowPreflight, createTaskCommandPermissionObserver } from '../../src/application/workflow-preflight-application.js';
import { getTaskApprovedCommandIds, resolveAllowedCommand } from '../../src/domain/command-policy.js';

test('実行前の許可観測は現在の方針とタスクの承認指紋を照合する', async () => {
  const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };
  const hash = (value) => createHash('sha256').update(value).digest('hex');
  const { getCommandPolicyFingerprint } = await import('../../src/domain/command-policy.js');
  const settings = { allowed_commands: [rule] };
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: getCommandPolicyFingerprint(rule, hash),
  } };
  const observePermission = createTaskCommandPermissionObserver({ getSettings: () => settings, task, commandId: 'git_status', hashText: hash });
  const preflight = createWorkflowPreflight({ observe: observePermission });
  const checks = [{ id: 'command_permission', kind: 'permission', required: true }];
  assert.equal((await preflight(checks)).status, 'ready');
  rule.timeout_seconds = 10;
  assert.equal((await preflight(checks)).status, 'blocked');
  assert.equal((await preflight([{ id: 'other', kind: 'permission', required: true }])).status, 'unconfirmed');
  assert.deepEqual(task.approved_command_ids, ['git_status']);
});

test('実行前確認は読み取り専用の観測失敗を未確認にし秘密情報を返さない', async () => {
  const calls = [];
  const preflight = createWorkflowPreflight({ observe: async ({ kind }) => {
    calls.push(kind);
    if (kind === 'connection') throw new Error('secret');
    return kind === 'tool' ? 'unavailable' : 'available';
  } });
  const result = await preflight([{ id: 'server', kind: 'connection', required: true },
    { id: 'tool', kind: 'tool', required: true }, { id: 'permission', kind: 'permission', required: true }]);
  assert.deepEqual(calls, ['connection', 'tool', 'permission']);
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.unconfirmed, ['server']);
  assert.doesNotMatch(JSON.stringify(result), /secret/u);
});

test('取消後は残りの観測を開始しない', async () => {
  const controller = new AbortController();
  let calls = 0;
  const preflight = createWorkflowPreflight({ observe: async () => { calls++; controller.abort(); return 'available'; } });
  await assert.rejects(preflight([{ id: 'server', kind: 'connection', required: true },
    { id: 'disk', kind: 'capacity', required: true }], { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('実行前の結果を再利用せず状態変化を再観測し不明な応答を拒否側に扱う', async () => {
  let permission = 'available';
  const preflight = createWorkflowPreflight({ observe: async () => permission });
  const checks = [{ id: 'permission', kind: 'permission', required: true }];
  assert.equal((await preflight(checks)).status, 'ready');
  permission = 'unavailable';
  assert.equal((await preflight(checks)).status, 'blocked');
  permission = 'approved';
  assert.equal((await preflight(checks)).status, 'unconfirmed');
});

test('不正な確認項目では観測ポートを呼ばない', async () => {
  let calls = 0;
  const preflight = createWorkflowPreflight({ observe: async () => { calls++; return 'available'; } });
  await assert.rejects(preflight([{ id: '../private', kind: 'tool', required: true }]), TypeError);
  assert.equal(calls, 0);
});

test('事前確認後にコマンド方針が変われば実行時の実契約で拒否する', async () => {
  const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };
  const settings = { allowed_commands: [rule] };
  const hash = (text) => createHash('sha256').update(text).digest('hex');
  const task = { approved_command_ids: ['git_status'], approved_command_policy_hashes: {
    git_status: hash(JSON.stringify(rule)),
  } };
  const preflight = createWorkflowPreflight({ observe: async () => {
    try { return getTaskApprovedCommandIds(settings, task, hash).includes('git_status') ? 'available' : 'unavailable'; }
    catch { return 'unavailable'; }
  } });
  const checks = [{ id: 'git_status', kind: 'permission', required: true }];
  assert.equal((await preflight(checks)).status, 'ready');
  rule.timeout_seconds = 10;
  await assert.rejects(resolveAllowedCommand(settings, task, { command_id: 'git_status', arguments: ['status'] },
    async () => true, hash), { code: 'COMMAND_APPROVAL_STALE' });
  assert.equal((await preflight(checks)).status, 'blocked');
});
