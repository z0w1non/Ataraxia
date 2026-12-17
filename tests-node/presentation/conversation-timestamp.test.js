import test from 'node:test';
import assert from 'node:assert/strict';
import { formatConversationTimestamp } from '../../src/presentation/conversation-timestamp.js';

test('会話時刻は保存文字列を変更せず指定したタイムゾーンで表示する', () => {
  const savedTimestamp = '2026-12-04T10:00:00Z';
  const display = formatConversationTimestamp(savedTimestamp, { locale: 'en-GB', timeZone: 'Asia/Tokyo' });
  assert.match(display, /19:00/u);
  assert.notEqual(display, savedTimestamp);
  assert.equal(savedTimestamp, '2026-12-04T10:00:00Z');
});

test('会話時刻の欠落値と不正値は表示しない', () => {
  assert.equal(formatConversationTimestamp('not-a-timestamp', { locale: 'en-GB', timeZone: 'Asia/Tokyo' }), '');
  assert.equal(formatConversationTimestamp(undefined), '');
  assert.equal(formatConversationTimestamp(''), '');
});
