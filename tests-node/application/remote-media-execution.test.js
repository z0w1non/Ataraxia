import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteMediaExecution } from '../../src/application/remote-media-execution.js';
import { createRemoteMediaHttpPort } from '../../src/platform/remote-media-http-port.js';

const id = '12345678-1234-4234-8234-123456789abc';
const request = { origin: 'https://example.com', payload: { prompt: 'synthetic' }, maxCostMinor: 20, currency: 'USD' };
test('外部送信は内容と費用の許可と永続記録の後に行い、切断時に再送しない', async () => {
  const events = []; let record;
  const receipt = { id, currency: 'USD', costMinor: 10, status: 'completed' };
  const service = createRemoteMediaExecution({ createId: () => id, fingerprintText: () => 'a'.repeat(64),
    authorize: async info => { assert.equal(info.payload.prompt, 'synthetic'); events.push('authorize'); return true; },
    journal: { async save(value) { record = value; events.push('save'); }, async read() { return record; } },
    transport: { async submit() { events.push('submit'); throw new Error('disconnected'); },
      async lookup() { events.push('lookup'); return receipt; }, async cancel() { return receipt; } } });
  const result = await service.start(request);
  assert.equal(result.uncertain, true);
  const resumed = await service.resume(id);
  assert.deepEqual(await service.reconcile(resumed), receipt);
  assert.deepEqual(events, ['authorize', 'save', 'submit', 'lookup']);
  await assert.rejects(service.reconcile({ id }));
  await assert.rejects(service.start({ ...request, origin: 'http://example.com' }));
});
test('外部 HTTP アダプターは未設定先と転送を拒否する', async () => {
  let calls = 0;
  const port = createRemoteMediaHttpPort({ allowedOrigins: ['https://example.com'],
    async fetchImpl(_url, options) { calls++; assert.equal(options.redirect, 'error'); return Response.json({ ok: true }); } });
  await assert.rejects(port.submit({ origin: 'https://other.example', id }));
  assert.equal(calls, 0);
  assert.deepEqual(await port.lookup({ origin: 'https://example.com', id }), { ok: true });
});
