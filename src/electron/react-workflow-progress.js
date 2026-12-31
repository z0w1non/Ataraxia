import { createElement as element, useEffect, useLayoutEffect, useState } from 'react';
import { formatWorkflowMetrics, formatWorkflowReason } from './workflow-display.js';
import { UiButton } from './react-ui-components.js';
import { progressPercent } from './progress-display.js';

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
    const label = heading ? heading + '（' + translate(statusLabels[step.status] ?? '実行中') + '）' : translate(statusLabels[step.status] ?? '実行中');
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

function MediaElapsed({ startedAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  return element('small', null, Math.max(0, Math.floor((now - startedAt) / 1000)) + ' s');
}

export function ConversationMediaProgress({ jobs, translate, onOpen, onCancel }) {
  const labels = { queued: '待機中', preparing: '準備中', checking: '容量確認中', offloading: '会話モデルを退避中',
    starting: '起動中', generating: '生成中', saving: '保存中', postprocessing: '後処理中',
    restoring: '会話モデルを復帰中', running: '処理中', complete: '完了', failed: '失敗', cancelled: '取消済み', cancelling: '取消中' };
  return element('section', { className: 'conversation-media-progress', 'aria-label': translate('メディア生成の進捗') },
    element('p', null, translate('メディア生成') + '（' + jobs.filter(job => job.status === 'complete').length + ' / ' + jobs.length + '）'),
    jobs.map(job => element('div', { key: job.index, className: 'conversation-media-progress-card' },
      element('div', { className: 'conversation-media-progress-heading' },
        element('strong', null, translate(({ image: '画像', video: '動画', speech: '音声', music: '音楽', effect: '効果音' })[job.type] ?? job.type)
          + '「' + job.name + '」'),
        onCancel && ['queued', 'running'].includes(job.status) ? element(UiButton, {
          className: 'ui-button icon-button', icon: 'dialog-close',
          label: job.name + '：' + translate('この生成を取消'),
          tooltip: translate('この生成を取消'), onClick: () => onCancel(job.index),
        }) : null),
      element('div', { className: 'conversation-media-progress-state' },
        element('span', { role: 'status', 'data-persistent-status': 'true' }, translate(labels[job.status === 'running' ? job.stage ?? 'running' : job.status] ?? '処理中')),
        job.status === 'running' ? element(MediaElapsed, { startedAt: job.startedAt }) : null),
      job.status === 'running' && progressPercent(job.progress, 100) !== null
        ? element('div', { className: 'progress-display' },
          element('progress', { max: 100, value: progressPercent(job.progress, 100), 'aria-label': translate('生成工程の進捗') }),
          element('span', { className: 'progress-percent' }, progressPercent(job.progress, 100) + '%')) : null,
      job.status === 'failed' ? element('p', null, translate(({ capacity: 'GPU・メモリ・保存先の空き容量を確認してください。',
        storage: '保存先の空き容量が不足しています。', gpu_busy: 'GPU メモリが使用中です。他の GPU 処理の終了後に再試行してください。',
        gpu_limit: 'GPU メモリの容量がモデルの要件を満たしていません。', memory: 'システムメモリが不足しています。',
        capacity_unknown: '必要な資源の空き容量を確認できませんでした。GPU と保存先の状態を確認してください。',
        busy: '他の処理の終了後に再試行してください。', timeout: '生成バックエンドの処理が時間内に完了しませんでした。',
        backend: '生成バックエンドで処理に失敗しました。' })[job.reason] ?? '生成できませんでした。モデルと参照素材を確認してください。')) : null,
      job.status === 'complete' && job.reference ? element('button', { type: 'button', className: 'ui-button',
        onClick: () => onOpen(job.reference) }, translate('成果物を開く')) : null)));
}
