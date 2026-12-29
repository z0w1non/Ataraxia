import { createElement as element, useEffect, useState } from 'react';
import { UiButton } from './react-ui-components.js';

function ProfileImage({ profile, loadIcon }) {
  const [source, setSource] = useState('');
  useEffect(() => {
    let current = true;
    setSource('');
    if (profile?.has_icon) void loadIcon(profile.kind, profile.id)
      .then((url) => { if (current) setSource(url); }).catch(() => {});
    return () => { current = false; };
  }, [profile?.kind, profile?.id, profile?.has_icon, loadIcon]);
  return element('span', { className: 'roleplay-profile-icon-slot', 'aria-hidden': true },
    element('img', { className: 'roleplay-profile-icon', alt: '', hidden: !source,
      ...(source ? { src: source } : {}) }));
}

export function RoleplayProfilePanel({ profiles, translate, loadIcon, onAdd, onEdit, onRemove, onDuplicate }) {
  const button = (text, icon, action, attributes = {}) => element(UiButton, {
    icon, className: 'ui-button button-with-icon', onClick: action, ...attributes,
  }, translate(text));
  return ['persona', 'character'].map((kind) => element('fieldset', {
    key: kind, className: 'settings-group ui-group', 'data-roleplay-kind': kind,
  }, element('legend', null, translate(kind === 'persona' ? 'ペルソナ' : 'キャラクター')),
  profiles.filter((profile) => profile.kind === kind).map((profile) => element('div', {
    key: profile.id, className: 'roleplay-profile-row', 'data-roleplay-id': profile.id,
  }, element(ProfileImage, { profile, loadIcon }), element('span', { className: 'roleplay-profile-name' }, profile.name),
  button('編集', 'edit-last', () => onEdit(profile)), button('削除', 'trash', () => onRemove(profile)),
  onDuplicate ? button('複製', 'copy', () => onDuplicate(profile), { 'data-roleplay-duplicate': '' }) : null)),
  button('追加', 'add', () => onAdd(kind), { 'data-roleplay-add': '' })));
}

export function RoleplaySelectionOptions({ kind, profiles, selected, translate, loadIcon, onSelect }) {
  return [null, ...profiles].map((profile) => {
    const value = profile?.id ?? '';
    return element('label', { key: value, className: 'roleplay-selection-option' },
      element('input', { className: 'ui-input', type: 'radio', name: 'roleplay-' + kind, value,
        defaultChecked: value === selected, onChange: (event) => {
          if (event.currentTarget.checked) onSelect(kind, event.currentTarget.value);
        } }),
      profile ? element(ProfileImage, { profile, loadIcon }) : null,
      element('span', null, profile?.name ?? translate('未選択')));
  });
}

export function RoleplayEditorFields({ profile, translate, onChoose, onCrop, onClear, onCancel }) {
  const action = (text, icon, onClick, attributes = {}) => element(UiButton, {
    className: 'ui-button button-with-icon', icon, onClick, ...attributes,
  }, translate(text));
  return [
    element('div', { key: 'name', className: 'ui-field' }, element('label', { className: 'ui-label' }, translate('名前'),
      element('input', { className: 'ui-input', 'data-roleplay-name': '', required: true, maxLength: 200, defaultValue: profile?.name ?? '' }))),
    element('div', { key: 'description', className: 'ui-field' }, element('label', { className: 'ui-label' }, translate('説明'),
      element('textarea', { className: 'ui-textarea', 'data-roleplay-description': '', maxLength: 32768, rows: 8,
        defaultValue: profile?.description ?? '', placeholder: '{{user}} / {{char}}' }))),
    element('p', { key: 'status', role: 'status', 'data-roleplay-status': '' }),
    element('img', { key: 'preview', className: 'roleplay-icon-preview', alt: '', hidden: !profile?.has_icon }),
    element('div', { key: 'actions', className: 'dialog-actions' },
      action('アイコンを選択', 'dialog-file', onChoose), action('アイコンを再クロップ', 'image-crop', onCrop),
      action('アイコンを解除', 'remove-attachment', onClear), action('キャンセル', 'dialog-close', onCancel),
      action('保存', 'save', undefined, { type: 'submit', 'data-roleplay-save': '' })),
  ];
}

export function RoleplayDialogHeader({ id, title, closeLabel, onClose }) {
  return [
    element('h3', { key: 'title', id }, title),
    element(UiButton, { key: 'close', className: 'ui-button button-with-icon', icon: 'dialog-close', onClick: onClose }, closeLabel),
  ];
}

export function RoleplayDialogActions({ actions }) {
  return actions.map(({ id, label, icon, type, disabled, onClick }) => element(UiButton, {
    key: id, className: 'ui-button button-with-icon', icon, type, disabled, onClick, 'data-roleplay-action': id,
  }, label));
}
