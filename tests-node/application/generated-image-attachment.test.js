import test from 'node:test';
import assert from 'node:assert/strict';
import { createGeneratedImageAttachment } from '../../src/application/generated-image-attachment.js';

const input = { projectName: 'Sample', sessionId: 'session-test', imageId: '12345678-1234-4234-8234-123456789abc' };

test('生成画像は検証済みの会話作業領域にだけ添付し、不正な識別子や解決失敗では書き込まない', async () => {
  const calls = [], task = { working_directory: 'workspace' }, bytes = Buffer.from('synthetic');
  const attach = createGeneratedImageAttachment({
    getExecutionData: async (...args) => { calls.push(['task', ...args]); return { task }; },
    resolveWorkspace: async value => { calls.push(['workspace', value]); return 'synthetic-root'; },
    readImage: async id => { calls.push(['read', id]); return { bytes }; },
    getLimits: () => ({ maxMediaBytes: 100 }),
    storeImage: async value => { calls.push(['store', value]); return 'attachment'; },
  });
  await assert.rejects(attach({ ...input, sessionId: '../other' }));
  await assert.rejects(attach({ ...input, imageId: '../other' }));
  assert.deepEqual(calls, []);
  assert.equal(await attach(input), 'attachment');
  assert.deepEqual(calls, [
    ['task', input.projectName, input.sessionId],
    ['workspace', { projectName: input.projectName, sessionId: input.sessionId, task }],
    ['read', input.imageId], ['store', { workspaceRoot: 'synthetic-root', imageId: input.imageId, bytes, maxMediaBytes: 100 }],
  ]);
  const rejected = createGeneratedImageAttachment({
    getExecutionData: async () => ({ task }), resolveWorkspace: async () => { throw new Error('unsafe'); },
    readImage: async () => { throw new Error('unexpected read'); },
    storeImage: async () => { throw new Error('unexpected write'); }, getLimits: () => ({}),
  });
  await assert.rejects(rejected(input), /unsafe/u);
});
