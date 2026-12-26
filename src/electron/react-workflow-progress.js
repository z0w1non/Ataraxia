import { createElement as element, useEffect, useLayoutEffect, useState } from 'react';
import { formatWorkflowMetrics, formatWorkflowReason } from './workflow-display.js';

const statusLabels = { running: '実行中', complete: '完了', failed: '失敗', cancelled: '取消', waiting: '待機中' };

function RunningWorkflowMetrics({ startedAt, retryCount, retryLimit }) {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!Number.isFinite(startedAt)) return;
    const timer = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(timer);
  }, [startedAt]);
  const elapsedMs = Number.isFinite(startedAt) ? Math.max(0, Math.floor(now - startedAt)) : undefined;
  return formatWorkflowMetrics({ elapsedMs, retryCount, retryLimit });
}

function StreamingWorkflowText({ text, fadeMs }) {
  const [parts, setParts] = useState([text]);
  useLayoutEffect(() => {
    setParts(previous => {
      const current = previous.join('');
      if (current === text) return previous;
      if (!text.startsWith(current)) return [text];
      const next = [...previous, text.slice(current.length)];
      return next.length > 100 ? [next.slice(0, 50).join(''), ...next.slice(50)] : next;
    });
  }, [text]);
  return element('pre', null, parts.map((part, index) => element('span', {
    key: index, className: 'streaming-new-text', style: { animationDuration: fadeMs + 'ms' },
  }, part)));
}

export function WorkflowProgress({ progress, expanded = [], translate, fadeMs = 0 }) {
  return progress.map((step, index) => {
    const elapsed = Number.isSafeInteger(step.elapsed_ms) && step.elapsed_ms >= 0 ? step.elapsed_ms : null;
    const retries = Number.isSafeInteger(step.retry_count) && step.retry_count >= 0 ? step.retry_count : null;
    const limit = Number.isSafeInteger(step.retry_limit) && step.retry_limit >= -1 ? step.retry_limit : null;
    const reason = step.retry_reason ?? step.error_code;
    const hasMetrics = step.status !== 'running' || (retries !== null && retries > 0);
    const body = step.status === 'complete' ? step.body : step.preview;
    return element('details', { key: index, className: 'ui-disclosure', open: expanded[index] ?? false,
      'data-workflow-timeline-step': step.status, 'data-role': step.role },
      element('summary', { className: 'ui-disclosure-trigger', 'aria-live': 'polite' },
        fadeMs ? element('span', { key: step.status, className: 'workflow-stream-label' },
          step.heading + ' · ' + translate(statusLabels[step.status] ?? '実行中'))
          : step.heading + ' · ' + translate(statusLabels[step.status] ?? '実行中'),
        element('small', { className: 'conversation-generation-duration' },
          step.status === 'running' ? element(RunningWorkflowMetrics, { startedAt: step.displayStartedAt,
            retryCount: retries, retryLimit: limit })
            : formatWorkflowMetrics({ elapsedMs: elapsed, retryCount: retries, retryLimit: limit }))),
      body ? (fadeMs && step.status === 'running' ? element(StreamingWorkflowText, { text: body, fadeMs })
        : element('pre', null, body)) : null,
      hasMetrics && reason != null ? element('p', null, translate('理由') + ': ' + formatWorkflowReason(reason, translate)) : null);
  });
}

export function PendingWorkflowFields({ progress, expanded, translate, open = true, fadeMs = 0 }) {
  return element('details', { className: 'ui-disclosure conversation-workflow-details' + (fadeMs ? ' workflow-streaming' : ''),
    style: fadeMs ? { '--workflow-fade-duration': fadeMs + 'ms' } : undefined, open },
    element('summary', { className: 'ui-disclosure-trigger workflow-running-heading' }, translate('ワークフローを実行中')),
    element('p', { role: 'status' }, translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。')),
    element('div', { className: 'conversation-pending-workflow-roles', 'data-workflow-timeline': 'true' },
      element(WorkflowProgress, { progress, expanded, translate, fadeMs })));
}
