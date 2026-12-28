import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PendingWorkflowFields, WorkflowProgress } from '../../src/electron/react-workflow-progress.js';
import { formatWorkflowMetrics, formatWorkflowDuration, formatWorkflowReason, workflowRoleExpansion, workflowDisplayStart } from '../../src/electron/workflow-display.js';

test('実行ロールの遷移時だけ新しいロールを展開し、手動操作を保持する', () => {
  const first = [{ status: 'running' }];
  assert.deepEqual(workflowRoleExpansion(first, [], undefined), { index: 0, expanded: [true] });
  assert.deepEqual(workflowRoleExpansion(first, [false], 0), { index: 0, expanded: [false] });
  const next = [{ status: 'complete' }, { status: 'running' }];
  assert.deepEqual(workflowRoleExpansion(next, [true], 0), { index: 1, expanded: [false, true] });
  assert.deepEqual(workflowRoleExpansion(next.map(step => ({ ...step, status: 'complete' })), [false, true], 1),
    { index: 1, expanded: [false, true] });
});

test('ロールの試行上限は初回を含み、内部の理由コードを表示しない', () => {
  assert.equal(formatWorkflowMetrics({ elapsedMs: 10, retryCount: 2, retryLimit: 3 }, String),
    '10 ms  2 / 4');
  assert.equal(formatWorkflowMetrics({ elapsedMs: 0, retryCount: 0, retryLimit: -1 }), '0 ms  0 / ∞');
  assert.equal(formatWorkflowMetrics({}), '');
  assert.equal(formatWorkflowMetrics({ elapsedMs: 1234 }), '1 s');
  for (const [elapsed, expected] of [[999, '999 ms'], [1000, '1 s'], [1999, '1 s'], [2000, '2 s'],
    [59_999, '59 s'], [60_000, '1 m'], [90_000, '1 m'], [3_599_999, '59 m'],
    [3_600_000, '1 h'], [86_400_000, '1 d'], [90_061_000, '1 d'], [1_000 * 86_400_000, '999 d'],
    [-1, ''], [NaN, ''], [1.5, '']]) assert.equal(formatWorkflowDuration(elapsed), expected);
  assert.equal(workflowDisplayStart({ phase: 'A' }, undefined, 100), 100);
  assert.equal(workflowDisplayStart({ phase: 'A', elapsed_ms: 15 }, undefined, 100), 85);
  assert.equal(workflowDisplayStart({ phase: 'A' }, { phase: 'A', status: 'running', displayStartedAt: 25 }, 100), 25);
  assert.equal(formatWorkflowReason('empty_response', String), '応答が空です');
  assert.equal(formatWorkflowReason('INTERNAL_ERROR', String), '詳細を確認できません');
});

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
  assert.doesNotMatch(html, /未計測/u);
});

test('実行中は外側の折りたたみを使わずロールを直接表示する', () => {
  const html = renderToStaticMarkup(createElement(PendingWorkflowFields, {
    progress: [{ heading: '計画', status: 'running' }], translate: String, open: true,
  }));
  assert.match(html, /^<div class="conversation-workflow-details conversation-pending-workflow-roles"/u);
  assert.match(html, /aria-live="polite"/u);
  assert.doesNotMatch(html, /role="status"/u);
  assert.doesNotMatch(html, /ワークフローを実行中|実行状況/u);
  assert.match(html, /<summary[^>]*><span class="workflow-running-heading"><strong[^>]*>計画 · 実行中<\/strong><span class="workflow-running-spinner"[^>]*><\/span><\/span><small/u);
});

test('段階表示はフェード設定と途中の本文を共有する', () => {
  const html = renderToStaticMarkup(createElement(PendingWorkflowFields, {
    progress: [{ heading: '計画', status: 'running', preview: '途中' }], translate: String, fadeMs: 120,
  }));
  assert.match(html, /workflow-streaming/u);
  assert.match(html, /--workflow-fade-duration:120ms/u);
  assert.match(html, /workflow-stream-label/u);
  assert.match(html, /streaming-new-text/u);
});

test('実行中の回転アイコンは計測値に左右されずロール名の直後に置く', () => {
  const html = renderToStaticMarkup(createElement(PendingWorkflowFields, {
    progress: [{ heading: '調査担当', role: 'researcher', status: 'running', retry_count: 1, retry_limit: 3 }],
    translate: String, fadeMs: 120,
  }));
  const heading = /<span class="workflow-running-heading"><strong[^>]*>調査担当 · 実行中<\/strong><span class="workflow-running-spinner" aria-hidden="true"><\/span><\/span><small class="conversation-generation-duration">/u;
  assert.match(html, heading);
  for (const metrics of [{ elapsed_ms: 999, retry_count: 0, retry_limit: 1 },
    { elapsed_ms: 86400000, retry_count: 10, retry_limit: -1 }, {}]) {
    const rendered = renderToStaticMarkup(createElement(WorkflowProgress, {
      progress: [{ heading: '調査担当', status: 'running', ...metrics }], translate: String,
    }));
    assert.match(rendered, heading);
  }
  const named = renderToStaticMarkup(createElement(WorkflowProgress, {
    progress: [{ heading: '作業手順の設計', role_name: 'Core', role: 'core', status: 'running' }], translate: String,
  }));
  assert.match(named, /Core · 実行中/u);
  const fallback = renderToStaticMarkup(createElement(WorkflowProgress, {
    progress: [{ heading: '', role: 'researcher', status: 'running' }], translate: String,
  }));
  assert.match(fallback, /researcher · 実行中/u);
  assert.doesNotMatch(fallback, /workflow-running-spinner[^>]*>.*workflow-running-spinner/u);
});
