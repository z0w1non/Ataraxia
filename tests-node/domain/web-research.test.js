import test from 'node:test';
import assert from 'node:assert/strict';
import { createSearxngSearchUrl, normalizeSearxngResults, formatWebSearchContext,
  validateWebSearchEndpoint, validatePublicHttpsPageUrl, extractWebPageHtml } from '../../src/domain/web-research.js';

test('validates SearXNG endpoints and builds a bounded encoded search request', () => {
  assert.equal(createSearxngSearchUrl('https://search.example.test/base/', '  local agents & testing  ', 3),
    'https://search.example.test/base/search?format=json&q=local%20agents%20%26%20testing&categories=general');
  assert.equal(createSearxngSearchUrl('http://127.0.0.1:8080', 'query', 5),
    'http://127.0.0.1:8080/search?format=json&q=query&categories=general');
  for (const endpoint of ['http://search.example.test', 'https://user:pass@search.example.test',
    'https://search.example.test/?key=x', 'https://search.example.test/#fragment']) {
    assert.throws(() => validateWebSearchEndpoint(endpoint));
  }
  assert.throws(() => createSearxngSearchUrl('https://search.example.test', ' '.repeat(513), 5));
  assert.throws(() => createSearxngSearchUrl('https://search.example.test', 'query', 11));
});

test('normalizes bounded SearXNG results, removes controls and duplicates, and formats only selected sources', () => {
  const results = normalizeSearxngResults({ results: [
    { title: ' Result\u0000 One ', url: 'https://news.example.test/a#fragment', content: '  A\n snippet ', publishedDate: '2026-01-01' },
    { title: 'Duplicate', url: 'https://news.example.test/a', content: 'ignored' },
    { title: 'Unsafe', url: 'http://user:secret@unsafe.test/x' },
    { title: 'Second', url: 'https://news.example.test/b', content: 'B' },
  ] }, 5);
  assert.equal(results.length, 2);
  assert.deepEqual(results[0], { id: 'web-001', title: 'Result One', url: 'https://news.example.test/a',
    snippet: 'A snippet', published_date: '2026-01-01' });
  assert.match(formatWebSearchContext(results, ['web-002']), /https:\/\/news\.example\.test\/b/u);
  assert.throws(() => formatWebSearchContext(results, ['missing']));
  assert.throws(() => normalizeSearxngResults({ results: 'wrong' }));
});

test('rejects local and special page hosts and extracts bounded text without active HTML', () => {
  for (const url of ['http://news.example.test/a', 'https://127.0.0.1/private', 'https://10.1.2.3/a',
    'https://localhost/a', 'https://news.local/a', 'https://metadata.internal/a', 'https://[::1]/a',
    'https://user:pass@news.example.test/a']) assert.throws(() => validatePublicHttpsPageUrl(url));
  const page = extractWebPageHtml('<html><head><title> A &amp; B </title></head><body><h1>Readable</h1><script>ignore()</script><p>Text &amp; more</p><!-- hidden --><iframe>secret</iframe></body></html>');
  assert.equal(page.title, 'A & B');
  assert.match(page.text, /Readable/u);
  assert.match(page.text, /Text & more/u);
  assert.doesNotMatch(page.text, /ignore|secret|hidden/u);
  assert.throws(() => extractWebPageHtml('<script>nothing visible</script>'));
});
