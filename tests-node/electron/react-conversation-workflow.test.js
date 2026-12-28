import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PendingWorkspaceChangeReview, WorkflowDetailsContents } from '../../src/electron/react-conversation-workflow.js';

test('変更確認はファイル差分の要約と許可済みコマンド識別子を表示する', () => {
  const html = renderToStaticMarkup(createElement(WorkflowDetailsContents, {
    roleResults: [], timeline: { steps: [{ heading: '実行', status: 'running', elapsedMs: null,
      retryCount: null, changeReview: { files: [{ path: 'src/a.txt', action: 'modify', startLine: 4, addedLines: 2, removedLines: 1 }],
        commandIds: ['test'] } }], waiting: false, replanCount: null }, generating: true, translate: String, mountQuote() {},
  }));
  assert.match(html, /src\/a\.txt/u);
  assert.match(html, /test/u);
  assert.match(html, /変更確認/u);
  assert.match(html, /開始行 4/u);
});

test('承認前の変更確認は開始行と期限を表示する', () => {
  const html = renderToStaticMarkup(createElement(PendingWorkspaceChangeReview, {
    review: { files: [{ path: 'a.txt', action: 'modify', startLine: 3, addedLines: 1, removedLines: 1,
      ranges: [{ beforeStart: 3, afterStart: 4, added: 2, removed: 1 }] }], commandIds: ['test'] },
    titleId: 'review', translate: String, close() {}, expiresAt: 2000, locale: 'ja-JP',
  }));
  assert.match(html, /開始行 3/u);
  assert.match(html, /開始行 3 → 4 · \+2 \/ −1/u);
  assert.match(html, /確認期限/u);
});

test('未承認コマンドは許可が必要な識別子を失敗の詳細に示す', () => {
  const html = renderToStaticMarkup(createElement(WorkflowDetailsContents, {
    roleResults: [], timeline: { steps: [{ heading: '実行', status: 'failed', elapsedMs: null, retryCount: null,
      approvalCommandId: 'git_status' }], waiting: false, replanCount: null }, generating: true, translate: String, mountQuote() {},
  }));
  assert.match(html, /コマンド承認が必要です/u);
  assert.match(html, /git_status/u);
});

test('保存済みロールと実行履歴を展開可能な領域に表示する', () => {
  const html = renderToStaticMarkup(createElement(WorkflowDetailsContents, {
    roleResults: [{ heading: '調査', roleIcon: 'researcher', body: '根拠', elapsedMs: null }],
    timeline: { steps: [{ heading: '確認', status: 'failed', elapsedMs: null, retryCount: 1, retryLimit: -1, errorCode: 'FAILED' }], waiting: true, replanCount: 2 },
    generating: true, translate: String, mountQuote: () => {},
  }));
  assert.doesNotMatch(html, /ワークフローを実行中|workflow-running-heading/u);
  assert.match(html, /data-workflow-role="true"/u);
  assert.match(html, /data-role-icon="researcher"/u);
  assert.match(html, /data-token-count-source-kind="role_result"/u);
  assert.match(html, /data-token-count-body="根拠"/u);
  assert.match(html, /data-workflow-timeline-step="failed"/u);
  assert.match(html, /1 \/ ∞/u);
  assert.match(html, /理由: 詳細を確認できません/u);
  assert.doesNotMatch(html, /FAILED|実行状況/u);
  assert.match(html, /待機中/u);
  assert.match(html, /再計画: 2/u);
  assert.doesNotMatch(html, /open=""/u);
});
