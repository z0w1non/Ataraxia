import { cloneElement, createElement, isValidElement } from 'react';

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
