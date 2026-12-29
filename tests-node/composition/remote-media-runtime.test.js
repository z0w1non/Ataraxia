import test from 'node:test';
import assert from 'node:assert/strict';
import { createRemoteMediaRuntime } from '../../src/composition/remote-media-runtime.js';
import { createTestUserDataEnvironment } from '../test-infrastructure/test-user-data-environment.js';
import { createRemoteMediaJournal } from '../../src/platform/remote-media-journal.js';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

test('未公開の中断記録は他のリモート依頼の一覧を妨げず、上書きもしない', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const root = path.join(isolated.root, 'remote-journal');
  const journal = createRemoteMediaJournal({ root });
  const state = { id: randomUUID(), origin: 'https://example.com', maxCostMinor: 2,
    currency: 'USD', fingerprint: 'a'.repeat(64) };
  try {
    await journal.save(state);
    const pending = path.join(root, '.pending-' + randomUUID() + '.tmp');
    await writeFile(pending, '{"partial":', { flag: 'wx' });
    const lock = path.join(root, '.lock-' + randomUUID());
    await writeFile(lock, '', { flag: 'wx' });
    await assert.rejects(journal.save({ ...state, maxCostMinor: 99 }), { code: 'EEXIST' });
    const other = { ...state, id: randomUUID() };
    const concurrent = await Promise.allSettled([journal.save(other), journal.save({ ...other, maxCostMinor: 99 })]);
    assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(concurrent.find(result => result.status === 'rejected').reason.code, 'EEXIST');
    assert.deepEqual(await journal.read(state.id), state);
    assert.deepEqual(new Set((await journal.list()).records.map(record => record.id)), new Set([state.id, other.id]));
    assert.equal(await readFile(pending, 'utf8'), '{"partial":');
    assert.equal(await readFile(lock, 'utf8'), '');
  } finally { isolated.cleanup(); }
});

test('外部メディアは通信ごとに許可し、切断後も同じ ID だけを照合する', async () => {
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

test('再起動後の保存済み依頼一覧は通信せず、照合には個別許可を要求する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  let calls = 0, allowed = true;
  const options = { directory: isolated.root, authorize: async () => allowed,
    async fetchImpl(_url, options) {
      calls++;
      const { id } = JSON.parse(options.body);
      return Response.json({ id, currency: 'USD', costMinor: 0, status: 'queued' });
    } };
  try {
    const first = createRemoteMediaRuntime(options);
    const result = await first.start({ origin: 'https://example.com', payload: {}, maxCostMinor: 2, currency: 'USD' });
    const restarted = createRemoteMediaRuntime(options);
    allowed = false;
    assert.deepEqual(await restarted.list(), { records: [{ id: result.id, origin: 'https://example.com', maxCostMinor: 2, currency: 'USD' }], next: null });
    assert.equal(calls, 1);
    assert.equal(await restarted.inspect({ id: result.id, origin: 'https://example.com' }), null);
    assert.equal(calls, 1);
  } finally { isolated.cleanup(); }
});

test('保存済み依頼は重複や欠落なくページをまたぎ、不正なカーソルを拒否する', async () => {
  const isolated = createTestUserDataEnvironment(process.cwd());
  const journal = createRemoteMediaJournal({ root: path.join(isolated.root, 'remote-journal') });
  const ids = Array.from({ length: 103 }, () => randomUUID()).sort();
  try {
    for (const id of ids) await journal.save({ id, origin: 'https://example.com', maxCostMinor: 0,
      currency: 'USD', fingerprint: 'a'.repeat(64) });
    const first = await journal.list(), second = await journal.list(first.next);
    assert.equal(first.records.length, 100); assert.equal(second.next, null);
    assert.deepEqual([...first.records, ...second.records].map(record => record.id), ids);
    await assert.rejects(journal.list('../other'));
  } finally { isolated.cleanup(); }
});
