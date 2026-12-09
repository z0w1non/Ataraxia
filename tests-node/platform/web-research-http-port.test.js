import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebResearchHttpPort } from '../../src/platform/web-research-http-port.js';

function response(status, body, contentType = 'application/json') {
  return { status, headers: new Headers({ 'content-type': contentType }), body: new ReadableStream({
    start(controller) { controller.enqueue(new TextEncoder().encode(body)); controller.close(); },
  }) };
}

test('searches through SearXNG with bounded non-redirecting HTTP and response read', async () => {
  let request;
  const port = createWebResearchHttpPort({ fetchImpl: async (...args) => { request = args; return response(200, '{"results":[]}'); } });
  const result = await port.searchJson('https://search.example.test/search?format=json&q=test&categories=general', { timeoutMs: 4000, maxResponseBytes: 100 });
  assert.equal(result.status, 200);
  assert.equal(result.contentType, 'application/json');
  assert.equal(request[1].redirect, 'manual');
  assert.equal(request[1].credentials, 'omit');
});

test('pins public DNS resolutions for HTTPS page requests and returns only the selected final URL', async () => {
  let called;
  const port = createWebResearchHttpPort({ resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
    requestPinned: async (...args) => { called = args; return { status: 200, contentType: 'text/html', body: '<p>page</p>' }; } });
  const result = await port.readPage('https://news.example.test/a', { timeoutMs: 12_000, maxResponseBytes: 1024 });
  assert.equal(called[0].href, 'https://news.example.test/a');
  assert.deepEqual(called[1].map((entry) => entry.address), ['93.184.216.34']);
  assert.equal(result.finalUrl, 'https://news.example.test/a');
});

test('bounds DNS resolution by the page request timeout', async () => {
  let requested = false;
  const port = createWebResearchHttpPort({ resolveHost: () => new Promise(() => {}),
    requestPinned: async () => { requested = true; return {}; } });
  await assert.rejects(port.readPage('https://news.example.test/', { timeoutMs: 10 }), /timed out/u);
  assert.equal(requested, false);
});

test('rejects mixed private DNS answers, redirects, and oversized responses', async () => {
  let requested = 0;
  const privateDns = createWebResearchHttpPort({ resolveHost: async () => [
    { address: '93.184.216.34', family: 4 }, { address: '10.0.0.2', family: 4 },
  ], requestPinned: async () => { requested += 1; return {}; } });
  await assert.rejects(privateDns.readPage('https://news.example.test/'));
  assert.equal(requested, 0);
  const redirect = createWebResearchHttpPort({ resolveHost: async () => [{ address: '93.184.216.34', family: 4 }],
    requestPinned: async () => ({ status: 302, contentType: 'text/html', body: '' }) });
  assert.equal((await redirect.readPage('https://news.example.test/')).status, 302);
  const tooLarge = createWebResearchHttpPort({ fetchImpl: async () => response(200, 'x'.repeat(20)) });
  await assert.rejects(tooLarge.searchJson('https://search.example.test/search', { timeoutMs: 1000, maxResponseBytes: 10 }));
});
