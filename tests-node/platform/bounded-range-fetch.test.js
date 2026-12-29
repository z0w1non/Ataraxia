import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoundedRangeFetch } from '../../src/platform/bounded-range-fetch.js';

test('範囲取得は並列数を制限し、再開位置から順序通りに返す', async () => {
  const source = Uint8Array.from({ length: 37 }, (_, index) => index);
  let active = 0, maximum = 0, requests = [];
  const fetchImpl = async (_url, options) => {
    const range = options.headers?.range;
    if (options.redirect === 'manual') return new Response(source.subarray(5), {
      status: 206, headers: { 'content-range': 'bytes 5-36/37' }
    });
    const [, from, to] = range.match(/^bytes=(\d+)-(\d+)$/u).map(Number);
    requests.push([from, to]); active++; maximum = Math.max(maximum, active);
    await new Promise(resolve => setTimeout(resolve, (40 - from) % 5));
    active--;
    return new Response(source.subarray(from, to + 1), { status: 206,
      headers: { 'content-range': 'bytes ' + from + '-' + to + '/37' } });
  };
  const fetchRanges = createBoundedRangeFetch({ fetchImpl, chunkBytes: 8, concurrency: 3 });
  const response = await fetchRanges('https://example.test/file', { redirect: 'manual', headers: { range: 'bytes=5-' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 5-36/37');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), source.subarray(5));
  assert.equal(maximum, 3);
  assert.deepEqual(requests, [[5, 12], [13, 20], [21, 28], [29, 36]]);
});

test('不正な範囲応答は失敗し、転送先のリダイレクトを許さない', async () => {
  const fetchImpl = async (_url, options) => options.redirect === 'manual'
    ? new Response('1234', { headers: { 'content-length': '4' } })
    : new Response('1234', { status: 200 });
  const response = await createBoundedRangeFetch({ fetchImpl, chunkBytes: 2 })('https://example.test/file', { redirect: 'manual' });
  await assert.rejects(response.arrayBuffer(), /range/u);
});
