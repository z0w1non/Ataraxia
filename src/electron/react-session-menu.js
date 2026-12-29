import { createElement as element, Fragment, useLayoutEffect, useRef, useState } from 'react';
import { UiButton } from './react-ui-components.js';
import { resolveSessionSubmenuPosition } from './session-submenu-position.js';
import { canSaveSessionSelection, shouldCloseSessionMenuForButton } from './session-selection-menu.js';
import { executeMenuOperation } from './ui-menu-operation.js';

const groupNames = ['identity', 'conversation', 'checkpoints', 'prompts', 'configuration', 'danger'];

function positionPopup(popup, anchor) {
  popup.style.position = 'fixed';
  popup.style.setProperty('position-area', 'none');
  popup.style.visibility = 'hidden';
  const position = resolveSessionSubmenuPosition(anchor, popup.getBoundingClientRect(),
    { width: window.innerWidth, height: window.innerHeight });
  popup.style.left = `${Math.round(position.left)}px`;
  popup.style.top = `${Math.round(position.top)}px`;
  popup.dataset.positionSide = position.side;
  popup.style.visibility = '';
}

function MenuAction({ action, trigger }) {
  const [busy, setBusy] = useState(false);
  return element(UiButton, { ...action.attributes, icon: action.icon, label: action.accessible,
    className: action.className ?? 'ui-button', disabled: busy, onClick: async (event) => {
      const button = event.currentTarget;
      if (!action.run) return;
      if (action.busy) setBusy(true);
      try { await executeMenuOperation(action, { button, trigger: trigger.current,
        isCurrent: (target) => button.isConnected && trigger.current?.isConnected
          && trigger.current.dataset.sessionActionsTrigger === target.sessionId }); }
      finally { if (action.busy) setBusy(false); }
    } }, action.label);
}

function Classification({ item }) {
  return element('label', { className: 'session-classification-control', 'data-icon': item.icon },
    element('span', null, item.label),
    element('select', { className: 'ui-select', 'data-session-status': item.id === 'status' ? item.sessionId : undefined,
      'data-session-priority': item.id === 'priority' ? item.sessionId : undefined, 'aria-label': item.accessible,
      defaultValue: item.value, onChange: (event) => item.change(event.currentTarget) },
    item.options.map((option) => element('option', { key: option.value, value: option.value }, option.label))));
}

export function MenuSubmenu({ item, sessionId, suffix = '', trigger }) {
  const button = useRef(null);
  const popup = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const [options, setOptions] = useState([]);
  const [value, setValue] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);
  const loading = useRef(false);
  const saving = useRef(false);
  const alive = useRef(true);
  const timer = useRef();
  const id = `session-submenu-${item.id}-${sessionId.replace(/[^A-Za-z0-9_-]/gu, '-')}${suffix}`;
  useLayoutEffect(() => {
    const target = popup.current;
    const triggerButton = button.current;
    const reposition = () => { if (target.matches(':popover-open') && button.current) positionPopup(target, button.current.getBoundingClientRect()); };
    // 非同期で項目が増減した後も、現在の起点に合わせて再配置する。
    const sizeObserver = new ResizeObserver(reposition);
    const toggle = async (event) => {
      const open = event.newState === 'open';
      setExpanded(open);
      if (open) {
        reposition();
        sizeObserver.observe(target);
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);
        if (item.load && !loaded.current && !loading.current) {
          loading.current = true;
          setBusy(true);
          try {
            const result = await item.load();
            if (alive.current) { setOptions(result.options); setValue(result.value); setStatus(result.status ?? ''); loaded.current = true; }
          } catch { if (alive.current) setStatus(item.loadError); }
          finally { loading.current = false; if (alive.current) setBusy(false); }
        }
      } else {
        sizeObserver.disconnect();
        window.removeEventListener('resize', reposition);
        window.removeEventListener('scroll', reposition, true);
      }
    };
    target.addEventListener('toggle', toggle);
    // レイアウト変更で静止ポインターの下に現れた項目が、開いている子を閉じないようにする。
    triggerButton.addEventListener('pointermove', open);
    target.addEventListener('pointerenter', keepOpen);
    for (const control of [triggerButton, target]) control.addEventListener('pointerleave', close);
    return () => {
      alive.current = false;
      sizeObserver.disconnect();
      clearTimeout(timer.current);
      target.removeEventListener('toggle', toggle);
      triggerButton.removeEventListener('pointermove', open);
      target.removeEventListener('pointerenter', keepOpen);
      for (const control of [triggerButton, target]) control.removeEventListener('pointerleave', close);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, []);
  const open = () => {
    clearTimeout(timer.current);
    if (!popup.current.matches(':popover-open')) {
      popup.current.showPopover({ source: button.current });
      positionPopup(popup.current, button.current.getBoundingClientRect());
    }
  };
  const keepOpen = () => clearTimeout(timer.current);
  const close = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // 子ポップオーバーへ移動中は、親を閉じて子の起点を隠さない。
      if (popup.current?.querySelector('[data-session-submenu]:popover-open')) return;
      if (!button.current?.matches(':hover, :focus-within') && !popup.current?.matches(':hover, :focus-within')
          && popup.current?.matches(':popover-open')) popup.current.hidePopover();
    }, 120);
  };
  const save = async () => {
    if (saving.current || !canSaveSessionSelection({ options, value, loaded: loaded.current, busy })) return;
    saving.current = true;
    setBusy(true);
    setStatus('');
    try { await item.save(value); if (alive.current) setStatus(item.saved); }
    catch { if (alive.current) setStatus(item.saveError); }
    finally { saving.current = false; if (alive.current) setBusy(false); }
  };
  const kindClass = item.id === 'agent-profile' ? 'session-agent-profile'
    : item.id === 'model-parameter-preset' ? 'session-model-parameter-preset' : item.id === 'export' ? 'session-export-menu' : '';
  return element(Fragment, null,
    element(UiButton, { ref: button, className: 'ui-button session-submenu-trigger',
      icon: item.icon ?? (item.id === 'export' ? 'save-as' : 'settings'), 'data-session-submenu-trigger': item.id,
      'aria-haspopup': 'true', 'aria-controls': id, 'aria-expanded': String(expanded), onClick: open, onFocus: open, onBlur: close }, item.label),
    element('div', { ref: popup, id, popover: 'auto', role: 'group', 'aria-label': item.accessible,
      className: `project-context-menu context-submenu session-submenu ${kindClass}`,
      'data-session-submenu': item.id },
    element('div', { className: 'context-submenu-items' }, item.load ? [
      element('select', { key: 'select', className: 'ui-select', 'aria-label': item.accessible, value,
        onChange: (event) => { setValue(event.target.value); setStatus(''); } }, options.map((option) =>
        element('option', { key: option.value, value: option.value }, option.label))),
      element(UiButton, { key: 'save', icon: 'save', disabled: !canSaveSessionSelection({ options, value, loaded: loaded.current, busy }),
        onClick: save }, item.saveLabel),
      element('span', { key: 'status', role: 'status' }, status),
    ] : item.actions.map((action) => renderMenuItem(action, { sessionId, suffix, trigger })))));
}

function renderMenuItem(item, { sessionId, suffix, trigger }) {
  if (item.type === 'classification') return element(Classification, { key: item.id + ':' + item.value, item });
  if (item.type === 'submenu') return element(MenuSubmenu, { key: item.id, item, sessionId, suffix, trigger });
  return element(MenuAction, { key: item.id, action: item, trigger });
}

// 操作の実体を保ったまま、常用操作と関連する操作を分ける。
export function organizeSessionMenu(groups, labels = { organize: '整理', conversation: '会話', settings: '設定' }) {
  const all = Object.values(groups).flat();
  const byId = new Map(all.map(item => [item.id, item]));
  const take = (ids) => ids.map(id => { const item = byId.get(id); byId.delete(id); return item; }).filter(Boolean);
  const primary = take(['rename', 'pinned', 'unread']);
  const organize = take(['status', 'priority', 'tags', 'archived', 'open-directory']);
  const conversation = take(['side-chat', 'related', 'summary', 'restore', 'snapshots']);
  const exporting = take(['export']);
  const danger = take(['delete']);
  const group = (id, icon, actions) => ({ type: 'submenu', id, icon, label: labels[id], accessible: labels[id], actions });
  return { identity: [...primary, ...(organize.length ? [group('organize', 'settings', organize)] : [])],
    conversation: [...(conversation.length ? [group('conversation', 'side-chat', conversation)] : []), ...exporting],
    checkpoints: [], prompts: [], configuration: byId.size ? [group('settings', 'settings', [...byId.values()])] : [], danger };
}

export function SessionMenu({ id, title, suffix = '', moreLabel, accessible, groups, groupLabels, controller }) {
  const trigger = useRef(null);
  const popup = useRef(null);
  const anchor = useRef(null);
  const [expanded, setExpanded] = useState(false);
  const popupId = `session-actions-${id}${suffix}`;
  const organized = organizeSessionMenu(groups, groupLabels);
  useLayoutEffect(() => {
    const target = popup.current;
    const toggle = (event) => {
      setExpanded(event.newState === 'open');
      if (event.newState === 'open' && target.matches(':popover-open')) {
        positionPopup(target, anchor.current ?? trigger.current.getBoundingClientRect());
      } else {
        for (const property of ['left', 'top', 'position-area', 'position', 'visibility']) target.style.removeProperty(property);
        target.removeAttribute('data-position-side');
        anchor.current = null;
      }
    };
    target.addEventListener('toggle', toggle);
    if (controller) controller.current = { openAt(x, y) {
      if (target.matches(':popover-open')) return;
      anchor.current = { left: x, right: x, top: y, bottom: y };
      positionPopup(target, anchor.current);
      target.showPopover();
      trigger.current.focus();
    } };
    return () => { target.removeEventListener('toggle', toggle); if (controller) controller.current = null; };
  }, []);
  return [element(UiButton, { key: 'trigger', ref: trigger, className: 'ui-button icon-button session-actions-trigger', icon: 'more',
    tooltip: moreLabel, label: accessible, 'data-session-actions-trigger': id, 'aria-haspopup': 'true',
    'aria-expanded': String(expanded), popoverTarget: popupId }),
  element('div', { key: 'popup', ref: popup, id: popupId, popover: 'auto', role: 'group',
    className: 'project-context-menu session-management-menu', 'data-session-actions': id, 'aria-label': accessible,
    onClick: (event) => {
      const button = event.target.closest('button');
      if (shouldCloseSessionMenuForButton(button) && popup.current.matches(':popover-open')) popup.current.hidePopover();
    }, onChange: (event) => {
      if (event.target.matches('select') && !event.target.closest('.session-submenu') && popup.current.matches(':popover-open')) popup.current.hidePopover();
    } }, element('div', { className: 'session-management-controls' }, groupNames.map((name) =>
      element('div', { key: name, className: 'session-menu-group', role: 'group', 'data-session-menu-group': name },
        (organized[name] ?? []).map((item) => renderMenuItem(item, { sessionId: id, suffix, trigger }))))))];
}
