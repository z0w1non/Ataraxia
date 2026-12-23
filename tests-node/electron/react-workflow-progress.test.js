import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PendingWorkflowFields, WorkflowProgress } from '../../src/electron/react-workflow-progress.js';

test('実行進捗は展開状態、本文、未計測と再試行情報を表示する', () => {
  const html = renderToStaticMarkup(createElement(WorkflowProgress, {
    progress: [{ heading: '計画', status: 'running', preview: '途中' },
      { heading: '確認', status: 'complete', body: '結果', retry_count: 1, retry_limit: 3 }],
    expanded: [true, false], translate: String,
  }));
  assert.match(html, /<details[^>]*open=""/u);
  assert.match(html, /<pre>結果<\/pre>/u);
  assert.match(html, /確認 · 完了/u);
  assert.match(html, /計画 · 実行中/u);
  assert.match(html, /途中/u);
  assert.match(html, /未計測 1 \/ 3/u);
});

test('実行中の表示は展開し、状態通知と段階一覧を分離する', () => {
  const html = renderToStaticMarkup(createElement(PendingWorkflowFields, {
    progress: [{ heading: '計画', status: 'running' }], translate: String, open: true,
  }));
  assert.match(html, /class="ui-disclosure conversation-workflow-details" open=""/u);
  assert.match(html, /role="status"/u);
  assert.match(html, /conversation-pending-workflow-roles/u);
  assert.match(html, /実行状況/u);
  assert.match(html, /<summary[^>]*>計画 · 実行中<\/summary>/u);
});
