import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalWebReadApi } from '../../src/platform/local-web-read-api.js';
import { createLocalWebResponse } from '../../src/platform/local-web-server.js';
import { startLocalWebServer } from '../../src/platform/local-web-server.js';
import { readFile } from 'node:fs/promises';

test('ローカルWeb待受は不正なポートを起動前に拒否する', async () => {
  await assert.rejects(startLocalWebServer({ ports: {}, assets: new Map(), port: -1 }), TypeError);
  await assert.rejects(startLocalWebServer({ ports: {}, assets: new Map(), port: 65536 }), TypeError);
});

test('Web閲覧は同一オリジンの読取APIだけを使用する', async () => {
  const source = await readFile(new URL('../../src/web/local-web-entry.js', import.meta.url), 'utf8');
  assert.match(source, /fetch\('\/api\/' \+ route/u);
  assert.match(source, /redirect: 'error'/u);
  assert.doesNotMatch(source, /https?:\/\//u);
});

test('Web依頼操作は同一オリジンの固定APIだけを使用する', async () => {
  const source = await readFile(new URL('../../src/web/local-web-request-panel.js', import.meta.url), 'utf8');
  assert.match(source, /fetch\('\/api\/request\/' \+ action/u);
  assert.match(source, /redirect: 'error'/u);
  assert.doesNotMatch(source, /https?:\/\//u);
});

test('静的配信は固定資産だけを返し認証情報を含むAPIをキャッシュしない', async () => {
  const api = async () => ({ status: 200, body: ['private'] });
  const request = (url, headers = {}) => createLocalWebResponse({ method: 'GET', url, headers: { host: '127.0.0.1:1234', ...headers } },
    { origin: 'http://127.0.0.1:1234', api, assets: new Map([['/', { type: 'text/html', body: Buffer.from('page') }]]) });
  assert.equal((await request('/')).status, 200);
  assert.equal((await request('/../config.json')).status, 404);
  assert.equal((await request('/', { host: 'evil.test' })).status, 403);
  const result = await request('/api/projects');
  assert.equal(result.headers['Cache-Control'], 'no-store');
  assert.match(result.headers['Content-Security-Policy'], /default-src 'none'/u);
});

test('ローカル閲覧APIは認証・同一オリジン・保存済み識別子を検査してから読み取る', async () => {
  const calls = [];
  const api = createLocalWebReadApi({ origin: 'http://127.0.0.1:1234', token: 'test-secret',
    listProjects: async () => ['alpha'], listSessions: async (project) => { calls.push(project); return [{ id: 's1', title: '会話' }]; },
    getConversation: async (...args) => { calls.push(args); return { entries: [{ kind: 'assistant_report', body: '回答' }] }; },
    getLocale: async () => ({ '会話': 'Conversation' }) });
  const request = (url, overrides = {}) => api({ method: 'GET', url,
    headers: { host: '127.0.0.1:1234', authorization: 'Bearer test-secret' }, ...overrides });
  assert.equal((await request('/api/projects')).status, 200);
  assert.equal((await request('/api/sessions?project=alpha')).body[0].id, 's1');
  assert.equal((await request('/api/conversation?project=alpha&session=s1')).body.entries[0].body, '回答');
  const count = calls.length;
  assert.equal((await request('/api/projects', { headers: { host: '127.0.0.1:1234' } })).status, 401);
  assert.equal((await request('/api/projects', { headers: { host: 'evil.test', authorization: 'Bearer test-secret' } })).status, 403);
  assert.equal((await request('/api/projects', { headers: { host: '127.0.0.1:1234', origin: 'https://evil.test', authorization: 'Bearer test-secret' } })).status, 403);
  assert.equal((await request('/api/sessions?project=other')).status, 404);
  assert.equal((await request('/api/conversation?project=alpha&session=other')).status, 404);
  assert.equal((await request('/api/conversation?project=alpha&session=s1&session=other')).status, 400);
  assert.equal((await request('/api/projects', { method: 'POST' })).status, 405);
  assert.equal(calls.length, count + 1);
});

test('閲覧先の失敗時に内部パスや例外本文を返さない', async () => {
  const api = createLocalWebReadApi({ origin: 'http://127.0.0.1:1234', token: 'secret',
    listProjects: async () => { throw new Error('private path'); }, listSessions: async () => [],
    getConversation: async () => ({}), getLocale: async () => ({}) });
  const result = await api({ method: 'GET', url: '/api/projects', headers: { host: '127.0.0.1:1234', authorization: 'Bearer secret' } });
  assert.equal(result.status, 500);
  assert.doesNotMatch(JSON.stringify(result.body), /private path/u);
});
