import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { runWorkflowPreflightCommand } from '../../scripts/check-workflow-preflight.js';
import { getCommandPolicyFingerprint } from '../../src/domain/command-policy.js';
import { hashUtf8Sha256 } from '../../src/platform/node-sha256.js';
import { createNodeWorkflowPreflight } from '../../src/platform/node-workflow-preflight-adapter.js';

test('実行前の容量は指定領域の利用可能ブロックから判定する', async () => {
  const workspacePath = resolve('synthetic-workspace');
  const calls = [];
  const preflight = createNodeWorkflowPreflight({ workspacePath, requiredBytes: 8193,
    inspectFileSystem: async (...args) => { calls.push(args); return { bavail: 2n, bsize: 4096n }; } });
  const checks = [{ id: 'workspace_capacity', kind: 'capacity', required: true }];
  assert.equal((await preflight(checks)).status, 'blocked');
  assert.deepEqual(calls, [[workspacePath, { bigint: true }]]);
  const ready = createNodeWorkflowPreflight({ workspacePath, requiredBytes: 8192,
    inspectFileSystem: async () => ({ bavail: 2n, bsize: 4096n }) });
  assert.equal((await ready(checks)).status, 'ready');
});

test('明示診断は指定領域の容量だけを読み不正な引数を拒否する', async () => {
  const run = (args) => runWorkflowPreflightCommand(args, { createPreflight: () => async () => ({
    status: 'ready', missing: [], unconfirmed: [], runtime_recheck_required: true,
  }) });
  const result = await run([resolve('synthetic-workspace'), '0']);
  assert.equal(result.exitCode, 0);
  assert.deepEqual(result.report.checked, ['workspace_capacity']);
  assert.equal(result.report.runtime_recheck_required, true);
  await assert.rejects(run(['relative', '0']), TypeError);
  await assert.rejects(run([resolve('synthetic-workspace'), '-1']), TypeError);
});

test('未接続の観測と容量取得失敗を許可とみなさず取消を伝播する', async () => {
  const preflight = createNodeWorkflowPreflight({ workspacePath: resolve('synthetic-workspace'), requiredBytes: 1,
    inspectFileSystem: async () => { throw new Error('unavailable'); } });
  const checks = ['capacity', 'connection', 'permission', 'tool'].map((kind) => ({
    id: kind === 'capacity' ? 'workspace_capacity' : kind, kind, required: true,
  }));
  assert.deepEqual((await preflight(checks)).unconfirmed, checks.map(({ id }) => id));
  const controller = new AbortController(); controller.abort();
  await assert.rejects(preflight(checks, { signal: controller.signal }), { name: 'AbortError' });
  assert.throws(() => createNodeWorkflowPreflight({ workspacePath: 'relative', requiredBytes: 1 }), TypeError);
  assert.throws(() => createNodeWorkflowPreflight({ workspacePath: resolve('.'), requiredBytes: -1 }), TypeError);
});

test('接続・ツール・許可は指定された観測ポートの結果だけを使う', async () => {
  const calls = [];
  const observe = (kind, status) => async (check, { signal }) => {
    calls.push([kind, check.id, signal]);
    return status;
  };
  const preflight = createNodeWorkflowPreflight({ workspacePath: resolve('.'), requiredBytes: 0,
    observeConnection: observe('connection', 'unknown'), observeTool: observe('tool', 'available'),
    observePermission: observe('permission', 'unavailable') });
  const controller = new AbortController();
  const checks = ['connection', 'tool', 'permission'].map((kind) => ({ id: kind, kind, required: true }));
  const result = await preflight(checks, { signal: controller.signal });
  assert.equal(result.status, 'blocked');
  assert.deepEqual(result.missing, ['permission']);
  assert.deepEqual(result.unconfirmed, ['connection']);
  assert.deepEqual(calls, checks.map(({ kind, id }) => [kind, id, controller.signal]));
});

test('明示診断の許可情報は実行時と同じ指紋で判定し入力内容を返さない', async () => {
  const rule = { id: 'git_status', executable: 'git', arguments_regex: '^status$', timeout_seconds: 5 };
  const permissionContext = { command_id: rule.id, settings: { allowed_commands: [rule] },
    task: { approved_command_ids: [rule.id], approved_command_policy_hashes: {
      [rule.id]: getCommandPolicyFingerprint(rule, hashUtf8Sha256),
    } } };
  const options = { permissionContext, createPreflight: (config) => createNodeWorkflowPreflight({ ...config,
    inspectFileSystem: async () => ({ bavail: 1n, bsize: 4096n }) }) };
  const args = [resolve('synthetic-workspace'), '0', '-'];
  const ready = await runWorkflowPreflightCommand(args, options);
  assert.deepEqual(ready.report.checked, ['workspace_capacity', 'command_permission']);
  assert.equal(ready.exitCode, 0);
  assert.doesNotMatch(JSON.stringify(ready.report), /git_status|status\$|executable/u);
  rule.timeout_seconds = 10;
  const blocked = await runWorkflowPreflightCommand(args, options);
  assert.equal(blocked.exitCode, 1);
  assert.deepEqual(blocked.report.missing, ['command_permission']);
  await assert.rejects(runWorkflowPreflightCommand(args, { ...options, permissionContext: null }), TypeError);
});

test('ツール確認は指定ファイルの存在とアクセスだけを観測し起動しない', async () => {
  const toolPath = resolve('synthetic-tool.exe');
  const calls = [];
  const options = { workspacePath: resolve('synthetic-workspace'), requiredBytes: 0, toolPath,
    inspectToolFile: async (path) => { calls.push(['stat', path]); return { isFile: () => true, isSymbolicLink: () => false }; },
    accessToolFile: async (path) => { calls.push(['access', path]); } };
  const checks = [{ id: 'tool_file', kind: 'tool', required: true }];
  assert.equal((await createNodeWorkflowPreflight(options)(checks)).status, 'ready');
  assert.deepEqual(calls, [['stat', toolPath], ['access', toolPath]]);
  const linked = createNodeWorkflowPreflight({ ...options,
    inspectToolFile: async () => ({ isFile: () => true, isSymbolicLink: () => true }) });
  assert.equal((await linked(checks)).status, 'blocked');
  const missing = createNodeWorkflowPreflight({ ...options, inspectToolFile: async () => { throw Object.assign(new Error(), { code: 'ENOENT' }); } });
  assert.equal((await missing(checks)).status, 'blocked');
  assert.throws(() => createNodeWorkflowPreflight({ ...options, toolPath: 'relative' }), TypeError);
});

test('明示診断はツールだけの入力を受け付けパスを出力しない', async () => {
  const toolPath = resolve('synthetic-tool.exe');
  const result = await runWorkflowPreflightCommand([resolve('synthetic-workspace'), '0', '-'], {
    permissionContext: { tool_path: toolPath },
    createPreflight: (config) => createNodeWorkflowPreflight({ ...config,
      inspectFileSystem: async () => ({ bavail: 1n, bsize: 4096n }),
      inspectToolFile: async () => ({ isFile: () => true, isSymbolicLink: () => false }), accessToolFile: async () => {} }),
  });
  assert.deepEqual(result.report.checked, ['workspace_capacity', 'tool_file']);
  assert.equal(result.exitCode, 0);
  assert.equal(JSON.stringify(result.report).includes(toolPath), false);
});
