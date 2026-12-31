import { createElement as element, useRef } from 'react';
import { UiButton } from './react-ui-components.js';
import { SessionMenu } from './react-session-menu.js';

// 詳細メニューは既存の操作Adapterへ接続し、行の主要表示と選択操作はReactが管理する。
export function SessionRow({ projectName, session, recent = false, selected, running, labels, onSelect, menu }) {
  const controller = useRef(null);
  const suffix = recent ? '-recent' : '';
  const statusId = `session-workflow-status-${session.id}${suffix}`;
  const state = recent && projectName ? projectName + (session.unread ? '（' + labels.unread + '）' : '') : session.unread ? labels.unread : '';
  return element('li', { className: 'session-row project-panel-list-row', 'data-session-branch-depth': session.branch_depth,
    onContextMenu: (event) => {
      event.preventDefault(); event.stopPropagation(); controller.current?.openAt(event.clientX, event.clientY);
    } },
    element(UiButton, { 'data-session-id': session.id, [recent ? 'data-recent-session-select' : 'data-session-select']: session.id,
      'data-session-preview': 'true', 'data-session-title': session.title, 'data-project-name': projectName, 'aria-label': labels.accessible,
      'aria-pressed': String(Boolean(selected)), 'aria-busy': String(Boolean(running)),
      'aria-describedby': running ? statusId : undefined, onClick: onSelect },
    session.pinned ? element('span', { className: 'session-pin-indicator', 'aria-hidden': 'true' }) : null,
    element('span', { 'data-session-label': '' }, session.title),
    element('small', { 'data-session-state': session.id, hidden: !state }, state),
    element('small', { 'data-session-tags': session.id, hidden: recent }, labels.tags),
    element('small', { id: statusId, 'data-session-workflow-status': session.id, className: 'session-workflow-status', hidden: !running },
      running ? labels.running : '')),
    menu ? element(SessionMenu, { ...menu, controller, id: session.id, suffix } ) : null);
}

export function createReactSessionRow(props) { return element(SessionRow, props); }
