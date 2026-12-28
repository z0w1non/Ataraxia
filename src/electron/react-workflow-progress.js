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
    const heading = [step.role_name, step.heading, step.role, step.phase].find(value => typeof value === 'string' && value.trim());
    const label = [heading, translate(statusLabels[step.status] ?? '実行中')].filter(Boolean).join(' · ');
    return element('details', { key: index, className: 'ui-disclosure', open: expanded[index] ?? false,
      'data-workflow-timeline-step': step.status, 'data-role': step.role },
      element('summary', { className: 'ui-disclosure-trigger', 'aria-live': 'polite' },
        step.status === 'running' ? element('span', { className: 'workflow-running-heading' },
          element('strong', { className: 'workflow-stream-label' }, label),
          element('span', { className: 'workflow-running-spinner', 'aria-hidden': 'true' }))
          : element('strong', { className: 'workflow-stream-label' }, label),
        element('small', { className: 'conversation-generation-duration' },
          step.status === 'running' ? element(RunningWorkflowMetrics, { startedAt: step.displayStartedAt,
            retryCount: retries, retryLimit: limit })
            : formatWorkflowMetrics({ elapsedMs: elapsed, retryCount: retries, retryLimit: limit }))),
      body ? (fadeMs && step.status === 'running' ? element(StreamingWorkflowText, { text: body, fadeMs })
        : element('pre', null, body)) : null,
      hasMetrics && reason != null ? element('p', null, translate('理由') + ': ' + formatWorkflowReason(reason, translate)) : null);
  });
}

export function PendingWorkflowFields({ progress, expanded, translate, fadeMs = 0 }) {
  return element('div', { className: 'conversation-workflow-details conversation-pending-workflow-roles' + (fadeMs ? ' workflow-streaming' : ''),
    'data-workflow-timeline': 'true', style: fadeMs ? { '--workflow-fade-duration': fadeMs + 'ms' } : undefined },
    element(WorkflowProgress, { progress, expanded, translate, fadeMs }));
}
