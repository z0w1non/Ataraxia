import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { realpath, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createTaskCommandApprovals, resolveAllowedCommand } from '../src/domain/command-policy.js';
import { createNodeCommandRegexMatcher } from '../src/platform/node-command-regex-matcher.js';
import { createNodeProcessRunner } from '../src/platform/node-process-runner.js';
import { hashUtf8Sha256 } from '../src/platform/node-sha256.js';
import { commandFixture, trustedCommandScenario } from './support/command-workflow-scenario.js';
import { createOwnedWorkspace, removeOwnedWorkspace } from './support/owned-workflow-workspace.js';

const trusted = trustedCommandScenario();
const testRegex = createNodeCommandRegexMatcher();
const command = { command_id: 'run_project_tests', arguments: ['--test', trusted.testPath] };
await assert.rejects(resolveAllowedCommand(trusted.policy, {}, command, testRegex, hashUtf8Sha256), { code: 'COMMAND_NOT_APPROVED' });
const task = await createTaskCommandApprovals({ settings: trusted.policy, task: {}, commandIds: ['run_project_tests'],
  hashText: hashUtf8Sha256, saveTask: async () => {} });
const resolved = await resolveAllowedCommand(trusted.policy, task, command, testRegex, hashUtf8Sha256);
await assert.rejects(resolveAllowedCommand(trusted.policy, task, { ...command, arguments: ['--eval', '1'] }, testRegex, hashUtf8Sha256),
  { code: 'COMMAND_NOT_ALLOWLISTED' });
const workspace = await createOwnedWorkspace(await realpath(os.tmpdir()), randomUUID().replaceAll('-', ''));
let processesStopped = true;
try {
  const file = path.join(workspace.path, commandFixture.path);
  const runner = createNodeProcessRunner();
  await writeFile(file, commandFixture.content, { encoding: 'utf8', flag: 'wx' });
  processesStopped = false;
  const failure = await runner.run(resolved, workspace.path);
  processesStopped = true;
  assert.equal(failure.timed_out, false);
  assert.notEqual(failure.exit_code, 0);
  await writeFile(file, '{"discount_divisor":100}\n', 'utf8');
  processesStopped = false;
  const success = await runner.run(resolved, workspace.path);
  processesStopped = true;
  assert.equal(success.exit_code, 0);
  assert.equal(success.timed_out, false);
  assert.match(success.stdout, /ataraxia-discount-regression/u);
  console.log('固定テストの失敗・成功と許可外引数の拒否を確認しました。');
} finally {
  if (!processesStopped) console.error(`プロセス終了未確認のため合成作業領域を保持しました: ${workspace.path}`);
  else if (!await removeOwnedWorkspace(workspace, true)) throw new Error('合成作業領域を削除できませんでした。');
}
