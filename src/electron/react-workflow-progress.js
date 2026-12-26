import { createElement as element } from 'react';

const statusLabels = { running: '実行中', complete: '完了', failed: '失敗', cancelled: '取消', waiting: '待機中' };

export function WorkflowProgress({ progress, expanded = [], translate }) {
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
        step.heading + ' · ' + translate(statusLabels[step.status] ?? '実行中'),
        hasMetrics ? element('small', { className: 'conversation-generation-duration' },
          (elapsed === null ? translate('未計測') : elapsed + ' ms') + (retries === null ? '' : ' ' + retries + ' / ' + (limit === -1 ? '∞' : limit ?? '?'))) : null),
      body ? element('pre', null, body) : null,
      hasMetrics && reason != null ? element('p', null, translate('理由') + ': ' + reason) : null);
  });
}

export function PendingWorkflowFields({ progress, expanded, translate, open = true }) {
  return element('details', { className: 'ui-disclosure conversation-workflow-details', open },
    element('summary', { className: 'ui-disclosure-trigger workflow-running-heading' }, translate('ワークフローを実行中')),
    element('p', { role: 'status' }, translate('Workflowを実行しています。依頼欄から順番待ちへ追加できます。')),
    element('section', { 'data-workflow-timeline': 'true', 'aria-label': translate('実行状況') },
      element('strong', null, translate('実行状況')),
      element('div', { className: 'conversation-pending-workflow-roles' },
        element(WorkflowProgress, { progress, expanded, translate }))));
}
