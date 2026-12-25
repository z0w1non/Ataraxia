import { cloneElement, createElement, isValidElement } from 'react';

// パスの末尾と拡張子を残し、元の文字列をツールチップで確認できるようにする。
export function FilePathLabel({ path }) {
  const separator = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  const name = path.slice(separator + 1);
  const dot = name.lastIndexOf('.');
  const extension = dot > 0 ? name.slice(dot) : '';
  const stem = extension ? name.slice(0, dot) : name;
  return createElement('span', { className: 'file-path-label', tabIndex: 0, role: 'group', 'aria-label': path, 'data-tooltip': path },
    createElement('span', { className: 'file-path-directory' }, path.slice(0, separator + 1)),
    createElement('span', { className: 'file-path-stem' }, stem),
    createElement('span', { className: 'file-path-extension' }, extension));
}

// 既存の共通ツールチップ層に属性を渡し、要素を追加しない。
export function UiTooltip({ text, children }) {
  if (!isValidElement(children) || typeof text !== 'string' || !text.trim()) {
    throw new TypeError('ツールチップには説明と要素が必要です。');
  }
  return cloneElement(children, { 'data-tooltip': text });
}

export function UiButton({ icon, label, tooltip, children, type = 'button', className = 'ui-button', ...attributes }) {
  const button = createElement('button', { ...attributes, type, className,
    ...(icon ? { 'data-icon': icon } : {}), ...(label ? { 'aria-label': label } : {}) }, children);
  return tooltip ? createElement(UiTooltip, { text: tooltip }, button) : button;
}

// 開閉はネイティブdialogの操作を使い、呼び出し側が保存と取消を決める。
export function UiDialog({ labelledBy, className = 'ui-dialog', children, ...attributes }) {
  if (!labelledBy) throw new TypeError('ダイアログには見出しの識別子が必要です。');
  return createElement('dialog', { ...attributes, className, 'aria-labelledby': labelledBy }, children);
}
