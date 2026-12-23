import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateLivePreflight } from '../support/live-preflight-probe.js';
import { createWorkflowPreflight } from '../../src/application/workflow-preflight-application.js';
import { parseLiveWorkflowOptions } from '../support/live-workflow-options.js';

test('実接続事前確認は生成せずトークン数と指定資源だけを観測する', async () => {
  let calls = 0;
  const result = await evaluateLivePreflight({ workspacePath: 'workspace', toolPath: 'tool', config: 'config',
    countTokens: async (config, text) => { calls++; assert.equal(config, 'config'); assert.equal(text, 'synthetic preflight'); return 3; },
    createPreflight: (options) => {
      assert.equal(options.requiredBytes, 1024);
      assert.equal(options.toolPath, 'tool');
      return createWorkflowPreflight({ observe: (check) => check.kind === 'connection' ? options.observeConnection() : 'available' });
    } });
  assert.equal(result.status, 'ready');
  assert.equal(calls, 1);
});

test('接続欠測を成功にせず事前確認は他の実測と分離する', async () => {
  const result = await evaluateLivePreflight({ countTokens: async () => { throw new Error('offline'); },
    createPreflight: ({ observeConnection }) => createWorkflowPreflight({
      observe: (check) => check.kind === 'connection' ? observeConnection() : 'available',
    }) });
  assert.deepEqual(result.unconfirmed, ['model_connection']);
  assert.equal(parseLiveWorkflowOptions(['--case', 'dev-001', '--preflight-probe']).preflightProbe, true);
  assert.throws(() => parseLiveWorkflowOptions(['--case', 'dev-001', '--preflight-probe', '--retrieval-probe']), /事前確認/u);
});
