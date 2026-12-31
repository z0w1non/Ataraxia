import { createElement as element, useState } from 'react';
import { ProjectRowHeader } from './react-project-menu.js';
import { SessionRow } from './react-session-row.js';
import { ConversationRow } from './react-conversation-row.js';
import { PendingWorkflowFields } from './react-workflow-progress.js';
import { createMenuOperation } from './ui-menu-operation.js';

// 合成アバターは実際の役割演技画像と同じ画像要素で表示する。
const avatar = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="5" fill="#64748b"/><circle cx="16" cy="11" r="6" fill="#e2e8f0"/><path d="M5 30c0-8 5-12 11-12s11 4 11 12" fill="#e2e8f0"/></svg>');

// 実画面と同じ行を合成データで描画する。選択と開閉はサンプル内だけに保持する。
export function DisplaySettingsScene({ options, translate: t }) {
  const [expanded, setExpanded] = useState(true);
  const [selected, setSelected] = useState('one');
  const [pinned, setPinned] = useState(['one']);
  const project = t('サンプルプロジェクト');
  const session = (id, title, pinned = false) => ({ id: 'preview-' + id, title: t(title), pinned, branch_depth: 0 });
  const sessions = [session('one', 'サンプルセッション', pinned.includes('one')),
    session('two', '別のセッション', pinned.includes('two'))];
  const row = (item, recent = false) => element(SessionRow, {
    key: item.id + (recent ? '-recent' : ''), projectName: project, session: item, recent,
    selected: selected === item.id.slice(8), running: false,
    labels: { accessible: item.title, tags: recent ? project : t('タグなし'), unread: '', running: '',
      },
    onSelect: () => setSelected(item.id.slice(8)),
    menu: { moreLabel: t('セッションの操作'), accessible: t('セッションの操作'), groups: {
      identity: [createMenuOperation({ id: 'pinned', icon: item.pinned ? 'unpin' : 'pin',
        label: t(item.pinned ? '固定を解除' : 'セッションを固定'), target: { sessionId: item.id },
        run: () => setPinned(previous => item.pinned ? previous.filter(id => id !== item.id.slice(8)) : [...previous, item.id.slice(8)]) })],
    } },
  });
  const workflow = options.workflow && options.showWorkflow ? { generating: false, roleResults: [
    { heading: t('計画'), body: t('目的を確認し、作業を順に進めます。'), roleIcon: 'planner', sourceId: 'preview-plan' },
    { heading: t('回答'), body: t('確認した内容をまとめました。'), roleIcon: 'reporter', sourceId: 'preview-report' },
  ] } : undefined;
  const base = { actions: [], attachments: [], label: '', index: 0 };
  const requestBody = t('作業の進め方を教えてください。');
  const request = { ...base, kind: 'user_query', label: t('依頼'), body: requestBody, avatar,
    quote: { body: requestBody, id: 'preview-request', primary: true },
    timestamp: options.requestTime ? { value: '2026-01-01T10:24:00', text: '10:24' } : null };
  const answer = { ...base, index: 1, kind: 'assistant_report', label: t('回答'), body: options.answer, avatar,
    quote: options.playing ? undefined : { body: options.answer, id: 'preview-answer', primary: true },
    workflow: options.playing ? undefined : workflow, duration: options.duration && !options.playing ? 1200 : null,
    timestamp: options.answerTime ? { value: '2026-01-01T10:25:00', text: '10:25' } : null };
  return element('div', { 'data-display-preview-root': '', 'data-density': options.density,
    'data-font-family': options.fontFamily, 'data-reduce-motion': String(options.reduceMotion),
    'data-gui-background': String(options.background), 'data-gui-panel-blur': String(options.blurEnabled) },
  element('div', { id: 'secondary-view', 'data-sidebar-open': 'true' },
    element('aside', { id: 'project-panel', 'aria-label': t('プロジェクトパネル') },
      element('ul', { id: 'project-list' },
        element('li', { 'data-project-row': '' },
          element('div', { className: 'project-row project-panel-list-row' },
            element(ProjectRowHeader, { name: project, expanded, onToggle: () => setExpanded(!expanded), showActions: false })),
          element('div', { className: 'project-sessions', id: 'project-sessions-' + project, hidden: !expanded },
            element('ul', null, sessions.map(item => row(item)))))),
      options.recent > 0 ? element('section', { className: 'session-group-spacing' },
        element('h3', null, t('最近のセッション')),
        element('ul', null, sessions.slice(0, options.recent).map(item => row(item, true)))) : null),
    element('section', { id: 'conversation-panel', 'aria-label': t('会話パネル') },
      element('ol', { id: 'conversation-entries', 'data-time-on-hover': String(options.timeOnHover) },
        element(ConversationRow, { model: request, translate: t }),
        options.playing && options.workflow && options.showWorkflow ? element('li', { className: 'conversation-pending-workflow' },
          element(PendingWorkflowFields, { translate: t, expanded: [true], fadeMs: options.fadeMs,
            progress: [{ role: 'planner', heading: t('計画'), status: 'running', preview: options.answer }] })) : null,
        element(ConversationRow, { model: answer, translate: t, streamFadeMs: options.playing && !options.reduceMotion ? options.fadeMs : 0, mountQuote: (node, body) => {
          node.querySelector('.conversation-markdown-body').textContent = body;
        } })))));
}
