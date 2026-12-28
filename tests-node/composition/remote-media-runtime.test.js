import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteMediaRuntime } from '../../src/composition/remote-media-runtime.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';

test('外部媒体は通信ごとに許可し、切断後も同じ ID だけを照合する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let allowed = false, calls = 0, receipt;
  const runtime = createRemoteMediaRuntime({ directory: isolated.root, authorize: async () => allowed,
    async fetchImpl(url, options) {
      calls++;
      if (options.method === 'POST' && new URL(url).pathname === '/v1/media/jobs') {
        const body = JSON.parse(options.body);
        receipt = { id: body.id, currency: body.currency, costMinor: 1, status: 'queued' };
        throw new Error('synthetic disconnect');
      }
      return Response.json(receipt);
    } });
  const request = { origin: 'https://example.com', payload: { prompt: 'synthetic' }, maxCostMinor: 2, currency: 'USD' };
  try {
    await assert.rejects(runtime.start(request)); assert.equal(calls, 0);
    allowed = true;
    const result = await runtime.start(request);
    assert.equal(result.uncertain, true); assert.equal(calls, 1);
    await assert.rejects(runtime.inspect({ id: result.id, origin: 'https://other.example' }));
    allowed = false;
    assert.equal(await runtime.inspect({ id: result.id, origin: request.origin }), null);
    assert.equal(calls, 1);
    allowed = true;
    assert.deepEqual(await runtime.inspect({ id: result.id, origin: request.origin }), receipt);
    assert.deepEqual(await runtime.inspect({ id: result.id, origin: 'https://EXAMPLE.com/' }), receipt);
    assert.equal(calls, 3);
  } finally { isolated.cleanup(); }
});

test('外部成果の取得は照合と個別許可を経て保存する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const bytes = Buffer.from('synthetic artifact'), sha256 = 'a'.repeat(64);
  const operations = []; let id, permitDownload = false, saved = 0;
  const runtime = createRemoteMediaRuntime({ directory: isolated.root,
    authorize: async detail => { operations.push(detail.operation ?? 'submit'); return detail.operation !== 'download' || permitDownload; },
    async fetchImpl(url, options) {
      const pathname = new URL(url).pathname;
      if (options.method === 'POST') {
        id = JSON.parse(options.body).id;
        return Response.json({ id, currency: 'USD', costMinor: 0, status: 'queued' });
      }
      if (pathname.endsWith('/artifact')) return new Response(bytes);
      return Response.json({ id, currency: 'USD', costMinor: 1, status: 'completed',
        artifact: { kind: 'audio', sha256, bytes: bytes.length } });
    },
    async saveArtifact(artifact, input) { saved++; assert.equal(artifact.sha256, sha256); assert.deepEqual(input, bytes);
      return { id: 'local', sha256 }; }
  });
  try {
    const result = await runtime.start({ origin: 'https://EXAMPLE.com/', payload: {}, maxCostMinor: 2, currency: 'USD' });
    const ref = { id: result.id, origin: 'https://EXAMPLE.com/' };
    assert.equal(await runtime.receive(ref), null); assert.equal(saved, 0);
    permitDownload = true;
    assert.deepEqual(await runtime.receive(ref), { kind: 'audio', id: 'local', sha256 });
    assert.deepEqual(operations, ['submit', 'lookup', 'download', 'lookup', 'download']);
  } finally { isolated.cleanup(); }
});
