import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrackedBackendCompletion } from '../../src/application/tracked-backend-completion.js';

const config = { api_server: 'http://127.0.0.1:5001' };
function fixture(sendCompletion, endpoint = { host: '127.0.0.1', port: 5001 }) {
  let active = 0;
  const backend = { getOwnedEndpoint: () => endpoint, beginGeneration: () => {
    active++; return () => { active--; };
  } };
  return { send: createTrackedBackendCompletion({ sendCompletion, getBackend: () => backend }), active: () => active };
}

test('同じ所有接続先への並行生成を個別に追跡して解放する', async () => {
  const pending = [];
  const { send, active } = fixture((_config, request, options) => new Promise(resolve => pending.push(() => resolve([request, options]))));
  const options = { onText() {} };
  const first = send(config, 'first', options);
  const second = send({ api_server: 'http://127.0.0.1:5001/base' }, 'second');
  assert.equal(active(), 2);
  pending[0](); assert.deepEqual(await first, ['first', options]); assert.equal(active(), 1);
  pending[1](); assert.deepEqual(await second, ['second', undefined]); assert.equal(active(), 0);
});

test('異なる origin、無効 URL、停止中の接続はそのまま送信する', async () => {
  const { send, active } = fixture(async () => active());
  for (const api_server of ['http://127.0.0.1:5002', 'https://127.0.0.1:5001', 'http://localhost:5001',
    'http://user@127.0.0.1:5001', 'invalid']) assert.equal(await send({ api_server }, {}), 0);
  const stopped = fixture(async () => stopped.active(), null);
  assert.equal(await stopped.send(config, {}), 0);
  const absent = createTrackedBackendCompletion({ sendCompletion: async () => 'ok', getBackend: () => null });
  assert.equal(await absent(config, {}), 'ok');
});

test('例外と取消でも追跡を解放し元の失敗を伝える', async () => {
  const failure = new Error('failed');
  const { send, active } = fixture(async (_config, _request, { signal }) => {
    signal?.throwIfAborted(); throw failure;
  });
  await assert.rejects(send(config, {}, {}), error => error === failure);
  assert.equal(active(), 0);
  const controller = new AbortController(); controller.abort(failure);
  await assert.rejects(send(config, {}, { signal: controller.signal }), error => error === failure);
  assert.equal(active(), 0);
});
