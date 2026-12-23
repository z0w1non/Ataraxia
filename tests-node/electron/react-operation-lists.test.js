import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RequestQueueRows, SnapshotRows } from '../../src/electron/react-operation-lists.js';

test('順番待ちの行は識別子と編集・削除の操作を保持する', () => {
  const html = renderToStaticMarkup(createElement(RequestQueueRows, { rows: [
    { id: 'q1', summary: '1. 依頼', editLabel: '編集: 依頼', removeLabel: '削除: 依頼' },
  ], editText: '編集', removeText: '削除' }));
  assert.match(html, /class="request-queue-entry"[^>]*data-queued-request-id="q1"/u);
  assert.match(html, /data-request-queue-action="edit"[^>]*data-queued-request-id="q1"[^>]*aria-label="編集: 依頼"/u);
  assert.match(html, /data-request-queue-action="remove"/u);
});

test('復帰点の行は日時と操作名を表示し操作対象を識別する', () => {
  const html = renderToStaticMarkup(createElement(SnapshotRows, { rows: [
    { id: 's1', name: '保存', captured: '日時', actions: [
      { operation: 'restore', text: '復元', label: '復元: 保存' },
      { operation: 'delete', text: '削除', label: '削除: 保存' },
    ] },
  ], emptyText: 'なし', onAction() {} }));
  assert.match(html, /<strong>保存<\/strong><small>日時<\/small>/u);
  assert.match(html, /data-snapshot-action="restore"[^>]*aria-label="復元: 保存"/u);
  assert.match(html, /data-snapshot-action="delete"/u);
  assert.match(renderToStaticMarkup(createElement(SnapshotRows, { rows: [], emptyText: 'なし' })), /<li>なし<\/li>/u);
});
