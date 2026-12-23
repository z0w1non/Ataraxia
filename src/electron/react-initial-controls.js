import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import { UiButton, UiDialog } from './react-ui-components.js';

function buttonFromElement(element) {
  const attributes = {};
  for (const { name, value } of element.attributes) {
    if (name === 'class' || name === 'type' || name === 'data-tooltip' || name === 'autofocus') continue;
    attributes[name] = value;
  }
  return createElement(UiButton, { ...attributes, className: element.className, type: element.type,
    tooltip: element.dataset.tooltip,
    ...(element.hasAttribute('autofocus') ? { ref: (node) => node?.setAttribute('autofocus', '') } : {}),
  }, element.textContent);
}

export function mountInitialControls(document) {
  const toggle = document.querySelector('#settings-view-toggle');
  const dialog = document.querySelector('#keyboard-shortcuts-dialog');
  const close = dialog?.querySelector('#keyboard-shortcuts-close');
  const title = dialog?.querySelector('#keyboard-shortcuts-title');
  const help = dialog?.querySelector('#keyboard-shortcuts-help');
  const header = dialog?.querySelector('.ui-dialog-header');
  if (![toggle, dialog, close, title, help, header].every(Boolean)) throw new Error('React共通部品の描画先がありません。');
  const toggleElement = buttonFromElement(toggle);
  const dialogElement = createElement(UiDialog, { id: dialog.id, className: dialog.className,
    labelledBy: dialog.getAttribute('aria-labelledby') },
  createElement('div', { className: header.className }, buttonFromElement(close),
    createElement('h2', { id: title.id }, title.textContent)),
  createElement('p', { id: help.id }, help.textContent));
  const roots = [];
  for (const [original, content] of [[toggle, toggleElement], [dialog, dialogElement]]) {
    const host = document.createElement('div');
    host.className = 'react-control-host';
    let rendered = content;
    if (original === dialog) {
      const parent = original.parentElement;
      original.remove();
      rendered = createPortal(content, parent);
    } else original.replaceWith(host);
    const root = createRoot(host);
    flushSync(() => root.render(rendered));
    roots.push(root);
  }
  return () => { for (const root of roots) root.unmount(); };
}
