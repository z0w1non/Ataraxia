import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLocalWebModel, createLocalWebExecutionGuard } from '../../src/application/local-web-execution-guard.js';

test('Web実行は書込みとコマンドをコミット前に拒否する', async () => {
  let commits = 0, validations = 0;
  const guard = createLocalWebExecutionGuard({ validateStageResult: async () => { validations++; return {}; },
    commitStageResult: async () => { commits++; } });
  for (const result of [{ file_changes: [{}], commands: [] }, { file_changes: [], commands: [{}] }]) {
    await assert.rejects(guard.validateStageResult({ result }));
  }
  assert.equal(validations, 0);
  await guard.validateStageResult({ result: { file_changes: [], commands: [] } });
  await assert.rejects(guard.commitStageResult({ validation: { plan: [{}], commands: [] } }));
  assert.deepEqual(await guard.commitStageResult({ validation: { plan: [], commands: [] } }),
    { files_changed: [], file_operations: [], commands_run: [] });
  assert.equal(commits, 0);
});
test('Webのモデル接続は数値ループバックだけに限定する', () => {
  assert.doesNotThrow(() => checkLocalWebModel({ api_server: 'http://127.0.0.1:1234' }));
  for (const api_server of ['http://example.com', 'http://localhost:1234', 'http://127.0.0.1.evil.test']) {
    assert.throws(() => checkLocalWebModel({ api_server }));
  }
});
