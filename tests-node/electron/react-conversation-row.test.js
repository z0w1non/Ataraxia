import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationRow, PendingConversationRequestContents } from '../../src/electron/react-conversation-row.js';

test('回答行は履歴、本文、操作、時刻を画面順に配置する', () => {
  const html = renderToStaticMarkup(createElement(ConversationRow, { model: {
    index: 2, kind: 'assistant_report', label: '回答 3', avatar: 'data:image/png;base64,AA==',
    workflow: { roleResults: [], timeline: { steps: [], waiting: true, replanCount: null }, generating: false },
    quote: { body: '回答', id: '2-0', primary: true }, actions: [], timestamp: { value: '2026-01-01T00:00:00Z', text: '時刻' },
    duration: 123, attachments: [],
  }, translate: String, mountQuote() {} }));
  assert.match(html, /<li[^>]*data-entry-kind="assistant_report"[^>]*tabindex="0"/u);
  assert.match(html, /aria-label="回答 3"/u);
  assert.match(html, /conversation-answer-layout/u);
  assert.match(html, /conversation-workflow-details/u);
  assert.match(html, /<time[^>]*dateTime="2026-01-01T00:00:00Z"/u);
  assert.match(html, /123 ms/u);
});

test('送信中の依頼は操作ボタンを無効にして添付名を表示する', () => {
  const html = renderToStaticMarkup(createElement(PendingConversationRequestContents, {
    model: { body: '依頼', id: 'pending-q', attachments: [{ label: '参考文書', items: ['a.txt'] }] }, mountQuote() {}, translate: String,
  }));
  assert.match(html, /aria-label="参考文書"/u);
  assert.match(html, /<li>a.txt<\/li>/u);
  assert.match(html, /<button[^>]*hidden=""[^>]*disabled=""/u);
});

test('設定提案の回答には確認操作を表示する', () => {
  const html = renderToStaticMarkup(createElement(ConversationRow, { model: {
    index: 2, kind: 'assistant_report', label: '回答', body: '変更案', actions: [], attachments: [],
    settingsProposal: { changes: [{ path: 'gui.font_scale', current: 100, value: 110 }] },
  }, translate: String, reviewSettingsProposal() {}, openSettingsHistory() {} }));
  assert.match(html, /設定変更案を確認/u);
  assert.doesNotMatch(html, /設定変更履歴を開く/u);
  assert.match(html, /role="status"/u);
});
