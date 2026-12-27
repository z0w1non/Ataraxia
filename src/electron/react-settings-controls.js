import { createElement, Fragment } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal, flushSync } from 'react-dom';
import { UiButton, UiDialog } from './react-ui-components.js';
import { settingsSubpages, resolveSettingsSubpage } from './settings-subpages.js';

// 初期HTMLの属性と翻訳済み文言を、既存の入力操作を保つReact要素へ変換する。
export function snapshotSettingsNode(node, key) {
  if (node.nodeType === 3) return node.textContent;
  if (node.nodeType !== 1) return null;
  const tag = node.tagName.toLowerCase();
  const names = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', readonly: 'readOnly',
    maxlength: 'maxLength', minlength: 'minLength', autocomplete: 'autoComplete', spellcheck: 'spellCheck',
    autofocus: 'autoFocus', colspan: 'colSpan', rowspan: 'rowSpan', formnovalidate: 'formNoValidate' };
  const booleans = new Set(['hidden', 'disabled', 'required', 'readonly', 'multiple', 'open', 'autofocus',
    'checked', 'selected', 'inert', 'formnovalidate']);
  const props = { key };
  for (const { name, value } of node.attributes) {
    if (/^on/iu.test(name)) throw new Error('設定HTMLのイベント属性は使用できません。');
    if (['value', 'checked', 'selected'].includes(name) && ['input', 'select', 'textarea', 'option'].includes(tag)) continue;
    if (name === 'style') {
      props.style = {};
      for (const property of node.style) {
        const propertyKey = property.startsWith('--') ? property : property.replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase());
        props.style[propertyKey] = node.style.getPropertyValue(property);
      }
    } else props[names[name] ?? name] = booleans.has(name) ? true : value;
  }
  if (tag === 'input') {
    if (node.value !== undefined) props.defaultValue = node.value;
    if (node.checked !== undefined) props.defaultChecked = node.checked;
  } else if (tag === 'select') {
    props.defaultValue = node.multiple ? [...node.selectedOptions].map((option) => option.value) : node.value;
  } else if (tag === 'textarea') props.defaultValue = node.value;
  else if (tag === 'option') props.value = node.value;
  if (['input', 'textarea'].includes(tag)) return createElement(tag, props);
  return createElement(tag, props, ...[...node.childNodes].map((child, index) => snapshotSettingsNode(child, index)));
}

export function mountSettingsPages(document) {
  const pages = [...document.querySelectorAll('[data-settings-content]')];
  if (!pages.length) throw new Error('設定画面がありません。');
  const contents = pages.map((page) => [...page.childNodes].map((node, index) => snapshotSettingsNode(node, index)));
  const roots = pages.map((page) => createRoot(page));
  flushSync(() => roots.forEach((root, index) => root.render(createElement(Fragment, null, ...contents[index]))));
  return () => roots.forEach((root) => root.unmount());
}

export function createSettingsTab(tab, selectedPage) {
  const selected = tab.page === selectedPage;
  return createElement(UiButton, { key: tab.page, id: tab.id, className: tab.className ?? 'ui-button',
    icon: tab.icon, role: 'tab', 'aria-selected': String(selected), 'aria-controls': tab.controls,
    ...(settingsSubpages[tab.page] ? { 'aria-expanded': String(selected) } : {}),
    'data-settings-page': tab.page, 'data-i18n': tab.translation, tabIndex: selected ? 0 : -1 }, tab.label);
}

function fromElement(element) {
  if (element.nodeType === 3) return element.textContent;
  if (element.nodeType !== 1) return null;
  const attributes = {};
  for (const { name, value } of element.attributes) {
    if (name === 'class') attributes.className = value;
    else if (name === 'style') {
      attributes.style = {};
      for (const property of element.style) {
        const key = property.startsWith('--') ? property : property.replace(/-([a-z])/gu, (_, letter) => letter.toUpperCase());
        attributes.style[key] = element.style.getPropertyValue(property);
      }
    }
    else if (name === 'autofocus') attributes.ref = (node) => node?.setAttribute('autofocus', '');
    else attributes[name] = value;
  }
  const children = [...element.childNodes].map(fromElement);
  if (element.tagName === 'BUTTON') return createElement(UiButton, attributes, ...children);
  return createElement(element.tagName.toLowerCase(), attributes, ...children);
}

export function mountSettingsControls(document, { onSubpageSelected = () => {}, translate = String } = {}) {
  const list = document.querySelector('#settings-tab-list');
  const dialog = document.querySelector('#settings-change-review');
  if (!list || !dialog) throw new Error('設定画面の描画先がありません。');
  const tabs = [...list.querySelectorAll('[role="tab"]')].map((element) => ({
    id: element.id, page: element.dataset.settingsPage, label: element.textContent,
    icon: element.dataset.icon, controls: element.getAttribute('aria-controls'),
    translation: element.dataset.i18n, className: element.className,
  }));
  const listRoot = createRoot(list);
  const previous = new Map();
  function selectPage(page, requested) {
    if (!tabs.some((tab) => tab.page === page)) throw new RangeError('設定タブがありません。');
    const subpage = resolveSettingsSubpage(page, requested, previous.get(page));
    if (subpage) previous.set(page, subpage);
    flushSync(() => listRoot.render(tabs.map((tab) => createElement(Fragment, { key: tab.page },
      createSettingsTab(tab, page),
      tab.page === page && settingsSubpages[page] ? createElement('div', {
        className: 'settings-subpages', role: 'group', 'aria-label': translate('設定の子項目'),
      }, ...settingsSubpages[page].map(([id, label]) => createElement('button', {
        key: id, type: 'button', className: 'ui-button settings-subpage', 'data-settings-subpage-button': id,
        'aria-current': id === subpage ? 'page' : undefined, onClick: () => onSubpageSelected(page, id),
      }, translate(label)))) : null))));
    return subpage;
  }
  selectPage(tabs.find((tab) => tab.id === 'settings-tab-display')?.page);
  const parent = dialog.parentElement;
  const content = [...dialog.childNodes].map(fromElement);
  const review = createElement(UiDialog, { id: dialog.id, className: dialog.className,
    labelledBy: dialog.getAttribute('aria-labelledby'), 'aria-describedby': dialog.getAttribute('aria-describedby') }, ...content);
  dialog.remove();
  const dialogRoot = createRoot(document.createElement('div'));
  flushSync(() => dialogRoot.render(createPortal(review, parent)));
  return { selectPage, dispose() { dialogRoot.unmount(); listRoot.unmount(); } };
}
