import { createElement as element, useRef } from 'react';
import { UiButton } from './react-ui-components.js';
import { createMenuOperation } from './ui-menu-operation.js';
import { MenuSubmenu } from './react-session-menu.js';

export function ProjectRowHeader({ name, moreLabel, createLabel, createAccessible, accessible,
  expanded = true, onToggle, showActions = true }) {
  const menuId = `project-actions-${name}`;
  return [
    element(UiButton, { key: 'accordion', className: 'ui-button project-accordion-trigger',
      'data-project-accordion': '', 'data-tooltip': name, 'aria-expanded': String(expanded), onClick: onToggle,
      'aria-controls': `project-sessions-${name}` }, element('span', { 'data-project-label': '' }, name)),
    showActions ? element('div', { key: 'actions', className: 'project-actions' },
      element(UiButton, { className: 'ui-button icon-button project-quick-create-session', icon: 'new-session',
        tooltip: createLabel, label: createAccessible, 'data-project-quick-create-session': '' }),
      element(UiButton, { className: 'ui-button icon-button project-actions-trigger', icon: 'more',
        tooltip: moreLabel, label: accessible, 'data-project-actions-trigger': '', 'aria-haspopup': 'true',
        'aria-expanded': 'false', popoverTarget: menuId }),
      element('div', { id: menuId, className: 'project-context-menu', popover: 'auto', role: 'group', 'aria-label': accessible })) : null,
  ];
}

// 操作の順序と識別子を一か所で管理し、既存の操作処理へ接続する。
export function projectMenuGroups(translate, projectName) {
  const action = (id, icon, label, attributes) => createMenuOperation({ id, icon, label: translate(label), attributes,
    target: { projectName }, confirmation: id === 'delete' ? 'dialog' : 'none' });
  return [
    [action('open-directory', 'folder-open', '保存済みディレクトリを開く', { 'data-open-project-directory': '' }),
      action('rename', 'rename-project', '名前変更', { 'data-rename-project': '' }),
      action('create', 'new-session', '新しいセッション', { 'data-create-session': '' })],
    [action('archived', 'folder-open', 'アーカイブ済みセッション', { 'data-view-archived-sessions': '' }),
      action('import', 'import', '会話をインポート', { 'data-import-conversation': '' })],
    [action('common', 'dialog-text', '共通プロンプトを編集', { 'data-edit-common-prompt': 'project', 'data-prompt-project': projectName }),
      action('edit-prompt', 'edit-last', 'プロンプト部品を編集', { 'data-edit-prompt-components': 'project' }),
      action('import-prompt', 'import', 'プロンプトを取り込む', { 'data-import-prompt-preset': '' }),
      action('versions', 'side-chat', '共通プロンプトの履歴', { 'data-prompt-versions': 'project' })],
    [action('permissions', 'settings', 'エージェント権限', { 'data-project-agent-permissions': '' }),
      action('profile', 'settings', 'プロジェクト既定の作業プロフィール', { 'data-project-agent-profile': '' }),
      action('rag', 'search', 'RAG設定', { 'data-project-rag-settings': '' }),
      action('knowledge', 'dialog-text', '知識メモを編集', { 'data-edit-knowledge-notes': '' }),
      action('import-knowledge', 'import', '知識メモを取り込む', { 'data-import-knowledge-notes': '' }),
      action('quick', 'session-prompt-button', 'クイックリクエストを管理', { 'data-quick-request-manage': '' }),
      action('refinement', 'edit-last', '改訂テンプレートを管理', { 'data-refinement-manage': '' })],
    [action('delete', 'trash', 'プロジェクトを削除する', { 'data-delete-project': '' })],
  ];
}

export function organizeProjectMenu(groups, labels) {
  const byId = new Map(groups.flat().map(action => [action.id, action]));
  const take = ids => ids.map(id => { const action = byId.get(id); byId.delete(id); return action; }).filter(Boolean);
  const group = (id, icon, actions) => ({ type: 'submenu', id, icon, label: labels[id], accessible: labels[id], actions });
  const primary = take(['create', 'import', 'archived', 'rename', 'open-directory']);
  const prompts = take(['common', 'edit-prompt', 'import-prompt', 'versions']);
  const knowledge = take(['knowledge', 'import-knowledge']);
  const direct = take(['quick', 'refinement']);
  const settings = take(['permissions', 'profile', 'rag']);
  const danger = take(['delete']);
  return [...primary, ...(prompts.length ? [group('prompts', 'dialog-text', prompts)] : []),
    ...(knowledge.length ? [group('knowledge', 'dialog-text', knowledge)] : []), ...direct,
    ...(settings.length ? [group('settings', 'settings', settings)] : []), ...byId.values(), ...danger];
}

export function ProjectMenuItems({ groups, labels = { prompts: 'プロンプト', knowledge: '知識メモ', settings: 'プロジェクト設定' } }) {
  const trigger = useRef(null);
  const items = organizeProjectMenu(groups, labels);
  const prepare = action => ({ ...action, attributes: { ...action.attributes, 'data-project-menu-action': action.id } });
  const render = (action) => action.type === 'submenu'
    ? element(MenuSubmenu, { key: action.id, sessionId: groups[0][0].target.projectName ?? 'project', suffix: '-project', trigger,
      item: { ...action, actions: action.actions.map(prepare) } })
    : element(UiButton, { key: action.id, icon: action.icon, ...action.attributes,
      'data-project-menu-action': action.id }, action.label);
  const sections = [
    items.filter(action => ['create', 'import', 'archived'].includes(action.id)),
    items.filter(action => ['rename', 'open-directory'].includes(action.id)),
    items.filter(action => !['create', 'import', 'archived', 'rename', 'open-directory', 'delete'].includes(action.id)),
    items.filter(action => action.id === 'delete'),
  ];
  return sections.filter(section => section.length).map((section, index) => element('div', {
    key: index, className: 'session-menu-group', role: 'group',
  }, section.map(render)));
}

export function ProjectRenameFields({ titleId, errorId, title, label, submit, cancel }) {
  return [
    element('h2', { key: 'title', id: titleId }, title),
    element('form', { key: 'form' },
      element('label', { className: 'ui-label' }, label,
        element('input', { className: 'ui-input', 'data-rename-input': '', required: true, maxLength: 64,
          pattern: '[A-Za-z0-9][A-Za-z0-9_\\-]{0,63}' })),
      element('p', { id: errorId, className: 'dialog-error', role: 'alert' }),
      element(UiButton, { type: 'submit' }, submit),
      element(UiButton, null, cancel)),
  ];
}

export function ProjectProfileFields({ titleId, title, description, label, accessible, save, cancel }) {
  return [
    element('h2', { key: 'title', id: titleId }, title),
    element('p', { key: 'description' }, description),
    element('label', { key: 'label', className: 'ui-label' }, label,
      element('select', { className: 'ui-select', 'aria-label': accessible })),
    element('p', { key: 'status', role: 'status', 'aria-live': 'polite' }),
    element('div', { key: 'actions', className: 'project-agent-profile-actions' },
      element(UiButton, { 'data-project-profile-save': '', disabled: true }, save),
      element(UiButton, null, cancel)),
  ];
}

export function ProjectArchiveFields({ titleId, title, close, accessible }) {
  return [
    element('div', { key: 'header', className: 'ui-dialog-header' },
      element(UiButton, { className: 'ui-button icon-button', icon: 'dialog-close', tooltip: close, label: close }),
      element('h2', { id: titleId }, title)),
    element('div', { key: 'content', className: 'project-sessions archived-session-browser' },
      element('ul', { 'data-archived-session-list': '', 'aria-label': accessible, 'aria-live': 'polite',
        'aria-relevant': 'additions removals', tabIndex: -1 })),
  ];
}

export function QuickRequestFields({ titleId, title, catalogLabel, save, importLabel, preview, cancelPreview, close }) {
  return [
    element('h2', { key: 'title', id: titleId }, title),
    element('form', { key: 'form' },
      element('label', { className: 'ui-label' }, catalogLabel,
        element('textarea', { className: 'ui-textarea', 'data-quick-request-catalog': '', required: true,
          maxLength: 1_048_576, rows: 6, spellCheck: false })),
      element(UiButton, { type: 'submit' }, save),
      element('p', { role: 'status', 'aria-live': 'polite' })),
    element('label', { key: 'import', className: 'ui-label' }, importLabel,
      element('textarea', { className: 'ui-textarea', 'data-quick-request-import': '', maxLength: 4_194_304,
        rows: 4, spellCheck: false })),
    element('div', { key: 'preview', className: 'quick-request-actions' },
      element(UiButton, { 'data-quick-request-action': 'preview' }, preview),
      element(UiButton, { 'data-quick-request-action': 'cancel-preview' }, cancelPreview)),
    element('div', { key: 'close', className: 'quick-request-actions' },
      element(UiButton, { 'data-quick-request-action': 'close' }, close)),
  ];
}
