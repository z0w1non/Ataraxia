import test from 'node:test';
import assert from 'node:assert/strict';
import { createKoboldCppReleaseHttpPort } from '../../src/platform/koboldcpp-release-http-port.js';

const latest = 'https://api.github.com/repos/LostRuins/koboldcpp/releases/latest';
function jsonResponse(body, { status = 200, contentType = 'application/json' } = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': contentType } });
}

test('reads only the fixed official latest-release endpoint with bounded unauthenticated JSON semantics', async () => {
  let call;
  const port = createKoboldCppReleaseHttpPort({ fetchImpl: async (...args) => { call = args; return jsonResponse({ tag_name: 'v1', assets: [] }); } });
  assert.deepEqual(await port(), { tag_name: 'v1', assets: [] });
  assert.equal(call[0], latest);
  assert.deepEqual(call[1], { method: 'GET', headers: { accept: 'application/vnd.github+json', 'user-agent': 'Ataraxia' },
    redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: call[1].signal });
});

test('rejects redirect, non-success, wrong MIME, malformed manifest, and oversized release response', async () => {
  for (const response of [
    new Response('', { status: 302, headers: { location: 'https://attacker.invalid/' } }),
    new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } }),
    new Response('{}', { headers: { 'content-type': 'text/plain' } }),
    new Response('[]', { headers: { 'content-type': 'application/json' } }),
    new Response('x'.repeat(100), { headers: { 'content-type': 'application/json' } }),
  ]) {
    const port = createKoboldCppReleaseHttpPort({ maxResponseBytes: 64, fetchImpl: async () => response });
    await assert.rejects(port());
  }
});

test('applies a strict request timeout bound', () => {
  assert.throws(() => createKoboldCppReleaseHttpPort({ timeoutMs: 0 }));
  assert.throws(() => createKoboldCppReleaseHttpPort({ timeoutMs: 60_001 }));
  assert.throws(() => createKoboldCppReleaseHttpPort({ maxResponseBytes: 0 }));
});

test('aborts a pending release request when the caller cancels runtime acquisition', async () => {
  const controller = new AbortController(); let requestStarted;
  const started = new Promise((resolve) => { requestStarted = resolve; });
  const port = createKoboldCppReleaseHttpPort({ fetchImpl: async (_url, { signal }) => new Promise((_resolve, reject) => {
    requestStarted(); signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }) });
  const pending = port({ signal: controller.signal });
  await started;
  const reason = new Error('cancelled by user'); controller.abort(reason);
  await assert.rejects(pending, (error) => error === reason);
});
