import { createElement as element } from 'react';
import { ConversationQuote } from './react-conversation-quote.js';
import { UiButton } from './react-ui-components.js';

const statusLabels = { running: '実行中', complete: '完了', failed: '失敗', cancelled: '取消', waiting: '待機中' };
const actionLabels = { create: 'ファイルを作成', modify: 'ファイルを変更', delete: 'ファイルを削除' };

function ChangeRanges({ ranges, translate }) {
  if (!Array.isArray(ranges) || !ranges.length) return null;
  return element('ul', null, ranges.map((range, index) => element('li', { key: index },
    translate('開始行') + ' ' + range.beforeStart + ' → ' + range.afterStart
    + ' · +' + range.added + ' / −' + range.removed)));
}

export function PendingWorkspaceChangeReview({ review, titleId, translate, close, expiresAt, locale }) {
  return [element('h2', { key: 'title', id: titleId }, translate('変更確認')),
    element('p', { key: 'reason' }, translate('コマンド承認が必要です。')),
    element('ul', { key: 'files' }, review.files.map((file) => element('li', { key: file.path },
      translate(actionLabels[file.action]) + ' · ' + file.path + ' · '
      + (file.addedLines === null || file.removedLines === null ? translate('未計測') : '+' + file.addedLines + ' / −' + file.removedLines),
      Number.isSafeInteger(file.startLine) ? element('div', null, translate('開始行') + ' ' + file.startLine) : null,
      element(ChangeRanges, { ranges: file.ranges, translate }),
      element('div', null, 'SHA-256 ' + (file.beforeHash || '—') + ' → ' + (file.afterHash || '—'))))),
    element('p', { key: 'commands' }, translate('予定コマンド') + ' · ' + review.commandIds.join(', ')),
    Number.isSafeInteger(expiresAt) ? element('p', { key: 'expiry' }, translate('確認期限') + ' · '
      + new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(expiresAt)) : null,
    element(UiButton, { key: 'close', onClick: close }, translate('閉じる'))];
}

function ChangeReview({ review, translate }) {
  return element('details', { className: 'ui-disclosure', 'data-workflow-change-review': 'true' },
    element('summary', { className: 'ui-disclosure-trigger' }, translate('変更確認')),
    element('p', null, translate('検証済みの変更計画')),
    element('ul', null, review.files.map((file) => element('li', { key: file.path },
      translate(actionLabels[file.action]) + ' · ' + file.path + ' · '
      + (file.addedLines === null || file.removedLines === null ? translate('未計測') : '+' + file.addedLines + ' / −' + file.removedLines),
      Number.isSafeInteger(file.startLine) ? element('div', null, translate('開始行') + ' ' + file.startLine) : null,
      element(ChangeRanges, { ranges: file.ranges, translate }),
      file.beforeHash || file.afterHash ? element('div', null, element('code', null,
        'SHA-256 ' + (file.beforeHash || '—') + ' → ' + (file.afterHash || '—'))) : null))),
    review.commandIds.length ? element('p', null, translate('予定コマンド') + ' · ' + review.commandIds.join(', ')) : null);
}

function Timeline({ timeline, translate }) {
  return element('details', { className: 'ui-disclosure', 'data-workflow-timeline': 'true' },
    element('summary', { className: 'ui-disclosure-trigger' }, translate('実行状況')),
    element('ol', null, timeline.steps.map((step, index) => {
      const limit = step.retryLimit === -1 ? '∞' : step.retryLimit ?? '?';
      const reason = step.retryReason ?? step.errorCode;
      return element('li', { key: index }, element('details', { className: 'ui-disclosure', 'data-workflow-timeline-step': step.status },
        element('summary', { className: 'ui-disclosure-trigger' }, step.heading + ' · ' + translate(statusLabels[step.status]),
          element('small', { className: 'conversation-generation-duration' },
            (step.elapsedMs === null ? translate('未計測') : step.elapsedMs + ' ms')
            + (step.retryCount === null ? '' : ' ' + step.retryCount + ' / ' + limit))),
        reason == null ? null : element('p', null, translate('理由') + ': ' + reason),
        step.approvalCommandId ? element('p', null, translate('コマンド承認が必要です。') + ' ' + step.approvalCommandId) : null,
        step.changeReview ? element(ChangeReview, { review: step.changeReview, translate }) : null));
    }), timeline.waiting ? element('li', { key: 'waiting' }, translate(statusLabels.waiting)) : null),
    timeline.replanCount === null ? null : element('p', null, translate('再計画') + ': ' + timeline.replanCount));
}

// 外側のdetailsは一覧が所有し、この部品がその内部だけを描画する。
export function WorkflowDetailsContents({ roleResults, timeline, generating, translate, mountQuote }) {
  return [
    element('summary', { key: 'heading', className: 'ui-disclosure-trigger' + (generating ? ' workflow-running-heading' : '') },
      translate(generating ? 'ワークフローを実行中' : 'ワークフローの詳細')),
    ...roleResults.map((role, index) => element('details', { key: 'role-' + index, className: 'ui-disclosure', 'data-workflow-role': 'true' },
      element('summary', { className: 'ui-disclosure-trigger', 'data-role-icon': role.roleIcon }, role.heading,
        role.roleIcon ? element('span', { className: 'role-heading-icon', 'aria-hidden': 'true' }) : null,
        element('small', { className: 'conversation-generation-duration' },
          role.elapsedMs === null ? translate('未計測') : role.elapsedMs + ' ms')),
      element('div', { className: 'conversation-role-quote', 'data-token-count-body': role.body,
        'data-token-count-source-kind': 'role_result' }, element(ConversationQuote, {
        quote: { body: role.body, id: role.sourceId, primary: false }, label: translate('選択箇所を引用'), mountQuote,
      })))),
    timeline.steps.length || timeline.waiting ? element(Timeline, { key: 'timeline', timeline, translate }) : null,
  ];
}
