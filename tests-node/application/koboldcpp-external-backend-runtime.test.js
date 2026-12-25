import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppExternalBackendRuntime } from '../../src/composition/koboldcpp-external-backend-runtime.js';

test('remote runtime connects only after authorization and disconnects without process control', async () => {
  const calls = [];
  const app = createKoboldCppExternalBackendRuntime({ id: 'remote', mode: 'remote', endpoint: 'https://backend.example',
    authorize: request => { calls.push(request.action); return true; },
    fetchImpl: async url => {
      calls.push(url);
      return new Response(JSON.stringify(url.endsWith('/version') ? { version: '1' } : { result: 'model' }));
    } });
  assert.equal((await app.connect()).state, 'connected');
  const release = await app.beginGeneration();
  await release();
  assert.equal((await app.disconnect()).state, 'stopped');
  assert.deepEqual(calls, ['connect', 'https://backend.example/api/extra/version', 'https://backend.example/api/v1/model']);
  assert.equal(app.start, undefined);
  assert.equal(app.stop, undefined);
});
