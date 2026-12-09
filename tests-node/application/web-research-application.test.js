import test from 'node:test';
import assert from 'node:assert/strict';
import { createWebResearchApplication } from '../../src/application/web-research-application.js';

const settings = { enabled: true, endpoint: 'https://search.example.test', maximum_results: 2 };
const persistence = { saveSettings: async () => {} };

test('requires enabled SearXNG settings and returns normalized bounded results only after an explicit search', async () => {
  const calls = [];
  const app = createWebResearchApplication({ getSettings: async () => settings, ...persistence,
    searchJson: async (...args) => { calls.push(args); return { status: 200, contentType: 'application/json', body: JSON.stringify({ results: [
      { title: 'First', url: 'https://news.example.test/a', content: 'summary' }, { title: 'Second', url: 'https://news.example.test/b' },
      { title: 'Third', url: 'https://news.example.test/c' },
    ] }) }; }, readPage: async () => ({}) });
  const result = await app.search('test query');
  assert.equal(result.length, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0].includes('q=test%20query'), true);
  const disabled = createWebResearchApplication({ getSettings: async () => ({ ...settings, enabled: false }), ...persistence,
    searchJson: async () => { throw new Error('must not call'); }, readPage: async () => ({}) });
  await assert.rejects(disabled.search('query'));
});

test('reads only the selected public HTTPS URL, rejects redirects and returns extracted untrusted text', async () => {
  let requested;
  const app = createWebResearchApplication({ getSettings: async () => settings, ...persistence, searchJson: async () => ({}),
    readPage: async (url, options) => { requested = { url, options }; return {
      status: 200, contentType: 'text/html; charset=utf-8', finalUrl: url, body: '<title>Page</title><p>Visible text</p><script>bad()</script>',
    }; } });
  const page = await app.readPage('https://news.example.test/article#part');
  assert.equal(requested.url, 'https://news.example.test/article');
  assert.equal(requested.options.timeoutMs, 12_000);
  assert.equal(page.title, 'Page');
  assert.equal(page.text, 'Page Visible text');
  assert.equal(page.url, 'https://news.example.test/article');
  const redirect = createWebResearchApplication({ getSettings: async () => settings, ...persistence, searchJson: async () => ({}),
    readPage: async (url) => ({ status: 302, contentType: 'text/html', finalUrl: url, body: '' }) });
  await assert.rejects(redirect.readPage('https://news.example.test/a'));
});

test('rejects malformed adapter responses before exposing search results or page text', async () => {
  const malformedSearch = createWebResearchApplication({ getSettings: async () => settings, ...persistence,
    searchJson: async () => ({ status: 200, contentType: 'text/html', body: '{}' }), readPage: async () => ({}) });
  await assert.rejects(malformedSearch.search('query'));
  const malformedPage = createWebResearchApplication({ getSettings: async () => settings, ...persistence, searchJson: async () => ({}),
    readPage: async (url) => ({ status: 200, contentType: 'text/html', finalUrl: 'https://other.example.test/page', body: '<p>secret</p>' }) });
  await assert.rejects(malformedPage.readPage('https://news.example.test/page'));
});

test('validates web settings before persistence and exposes only normalized settings', async () => {
  const saved = [];
  const app = createWebResearchApplication({ getSettings: async () => ({ ...settings }),
    saveSettings: async (value) => saved.push(value), searchJson: async () => ({}), readPage: async () => ({}) });
  assert.deepEqual(await app.getSettings(), { enabled: true, endpoint: `${settings.endpoint}/`, maximumResults: 2 });
  assert.deepEqual(await app.updateSettings({ enabled: true, endpoint: 'https://search.example.test/base', maximum_results: 4 }),
    { enabled: true, endpoint: 'https://search.example.test/base', maximum_results: 4 });
  assert.equal(saved.length, 1);
  await assert.rejects(app.updateSettings({ enabled: true, endpoint: 'http://192.168.1.2', maximum_results: 4 }));
  await assert.rejects(app.updateSettings({ enabled: false, endpoint: '', maximum_results: 11 }));
  assert.equal(saved.length, 1);
});
