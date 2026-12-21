import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSessionSearchQuery, matchesSessionSearchText } from '../../src/domain/session-search-query.js';
import { readFile } from 'node:fs/promises';

test('parses words, phrases, wildcard prefixes, OR groups and metadata filters', () => {
  const parsed = parseSessionSearchQuery('tag:research project:Alpha_Project pinned:true \"release plan\" OR draft*');
  assert.equal(parsed.valid, true);
  assert.deepEqual(parsed.filters, { tags: ['research'], tagNone: false, project: 'Alpha Project', pinned: true, archived: undefined });
  assert.deepEqual(parsed.groups, [[{ value: 'release plan', phrase: true, wildcard: false }], [{ value: 'draft', phrase: false, wildcard: true }]]);
});

test('case mode searches text ordinally and excludes metadata filters from terms', () => {
  const parsed = parseSessionSearchQuery('case: Build OR \"Final Result\"');
  assert.equal(parsed.caseSensitive, true);
  assert.equal(matchesSessionSearchText('Build', parsed), true);
  assert.equal(matchesSessionSearchText('build', parsed), false);
  assert.equal(matchesSessionSearchText('A final result', parsed), false);
});

test('documented case:<term> syntax searches exact-case body text and supports OR alternatives', () => {
  const single = parseSessionSearchQuery('case:Token');
  assert.equal(single.valid, true);
  assert.equal(single.caseSensitive, true);
  assert.equal(matchesSessionSearchText('Tokenizer', single), true);
  assert.equal(matchesSessionSearchText('tokenizer', single), false);

  const alternatives = parseSessionSearchQuery('case:Token OR Summary');
  assert.equal(alternatives.valid, true);
  assert.equal(alternatives.caseSensitive, true);
  assert.equal(matchesSessionSearchText('A Summary', alternatives), true);
  assert.equal(matchesSessionSearchText('a summary', alternatives), false);
});

test('matches all words within one OR group and any alternative group', () => {
  const parsed = parseSessionSearchQuery('alpha beta OR gamma*');
  assert.equal(matchesSessionSearchText('alpha beta found', parsed), true);
  assert.equal(matchesSessionSearchText('alpha only gamma-ray', parsed), true);
  assert.equal(matchesSessionSearchText('alpha only', parsed), false);
});

test('invalid syntax returns no-match without exposing parsed terms', () => {
  for (const query of ['\"unfinished', '\"\"', 'alpha OR', 'OR alpha', 'alpha**', 'pinned:maybe', 'unknown:value']) {
    const parsed = parseSessionSearchQuery(query);
    assert.equal(parsed.valid, false, query);
    assert.equal(matchesSessionSearchText('alpha', parsed), false, query);
  }
});

test('enforces query length, word count and OR group limits', () => {
  assert.equal(parseSessionSearchQuery('a'.repeat(257)).valid, false);
  assert.equal(parseSessionSearchQuery(Array(17).fill('word').join(' ')).valid, false);
  assert.equal(parseSessionSearchQuery(Array(9).fill('word').join(' OR ')).valid, false);
});

test('状態と未読と UTC 更新期間を検証し、曖昧な日付や重複を拒否する', () => {
  const parsed = parseSessionSearchQuery('status:none unread:false updated_after:2026-12-06 updated_before:2026-12-07T00:00:00Z');
  assert.equal(parsed.valid, true);
  assert.equal(parsed.filters.status, '');
  assert.equal(parsed.filters.unread, false);
  assert.equal(parsed.filters.updated_after, Date.parse('2026-12-06T00:00:00Z'));
  assert.equal(parsed.filters.updated_before, Date.parse('2026-12-07T00:00:00Z'));
  for (const query of ['status:unknown', 'status:done status:todo', 'unread:true unread:false',
    'updated_after:2026-02-30', 'updated_after:2026-12-06T25:00:00Z',
    'updated_after:2026-12-07 updated_before:2026-12-06', 'updated_before:12/06/2026']) {
    assert.equal(parseSessionSearchQuery(query).valid, false, query);
  }
});

test('検索の翻訳案内は新しいメタデータ条件を両言語で説明する', async () => {
  for (const language of ['ja', 'en']) {
    const source = await readFile(new URL(`../../locales/${language}.json`, import.meta.url), 'utf8');
    const locale = JSON.parse(source.replace(/^\uFEFF/u, ''));
    for (const token of ['status:', 'unread:', 'updated_after:', 'updated_before:']) {
      assert.ok(locale.gui_search_syntax.includes(token), `${language}: ${token}`);
    }
  }
});
