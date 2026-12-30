// 通常の入力は項目単位で編集し、元の JSON は既存の検証と連携に使用する。
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';
const controllers = new WeakMap();
const unsafe = key => ['__proto__', 'prototype', 'constructor'].includes(key);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const copy = value => structuredClone(value);
const infer = value => ({ type: Array.isArray(value) ? 'array' : object(value) ? 'object'
  : value === null ? 'null' : typeof value, dynamic: true });
function initial(schema = {}) {
  if (Object.hasOwn(schema, 'default')) return copy(schema.default);
  if (schema.nullable) return null;
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'array') return [];
  if (schema.type === 'object') {
    const result = {};
    const fields = () => typeof schema.fields === 'function' ? schema.fields(result) : schema.fields ?? {};
    for (const key of Object.keys(fields())) {
      const field = fields()[key];
      if (!field.optional) result[key] = initial(field);
    }
    return result;
  }
  if (schema.type === 'boolean') return false;
  if (schema.type === 'number' || schema.type === 'integer') return schema.min ?? 0;
  return schema.type === 'null' ? null : '';
}

export function refreshStructuredJsonForm(input) { controllers.get(input)?.(); }

export function connectStructuredJsonForm({ input, schema, translate = value => value }) {
  if (!input || controllers.has(input)) return;
  const doc = input.ownerDocument, field = input.parentElement;
  const host = doc.createElement('div'); host.className = 'structured-json-editor';
  const editor = doc.createElement('div'); editor.className = 'structured-json-form';
  const mode = doc.createElement('button'); mode.type = 'button'; mode.className = 'ui-button structured-json-mode';
  const status = doc.createElement('p'); status.className = 'structured-json-status'; status.hidden = true;
  status.setAttribute('role', 'status');
  field.append(host); host.append(mode, editor, input, status);
  let rawMode = false;
  function showMode() {
    editor.hidden = rawMode; input.hidden = !rawMode;
    mode.textContent = translate(rawMode ? '項目で編集' : 'JSONで編集');
    mode.setAttribute('aria-pressed', String(rawMode));
    status.hidden = true; status.textContent = '';
  }
  mode.addEventListener('click', () => {
    if (rawMode) {
      try { JSON.parse(input.value); }
      catch {
        status.textContent = translate('JSONの形式を確認してください。'); status.hidden = false;
        input.focus(); return;
      }
      refresh();
    }
    rawMode = !rawMode; showMode();
    if (rawMode) input.focus();
  });
  showMode();
  let value, lastRaw, invalid = false;
  const selections = new WeakMap();
  const orderLists = new WeakMap();
  const element = (tag, text, cls) => {
    const node = doc.createElement(tag);
    if (text != null) node.textContent = translate(text);
    if (cls) node.className = cls;
    return node;
  };
  const button = (label, fn) => {
    const node = element('button', label, 'ui-button'); node.type = 'button';
    node.addEventListener('click', fn); return node;
  };
  function commit(render = false) {
    input.value = JSON.stringify(value, null, 2); lastRaw = input.value; invalid = false;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (render) draw();
  }
  function draw() {
    editor.replaceChildren();
    if (invalid) { editor.append(element('p', '入力内容を確認してください。')); return; }
    function render(parent, spec, get, set, label, depth = 0) {
      if (depth > 12) return;
      const accessibleLabel = label;
      let current = get();
      spec = spec ?? infer(current);
      const row = element('div', null, 'structured-json-row');
      parent.append(row);
      if (spec.dynamic) {
        const type = element('select', null, 'ui-select');
        type.setAttribute('aria-label', translate('項目の種類'));
        for (const choice of ['string', 'number', 'boolean', 'object', 'array', 'null']) {
          const option = element('option', choice); option.value = choice; type.append(option);
        }
        type.value = spec.type;
        type.addEventListener('change', () => { set(initial({ type: type.value })); commit(true); });
        row.append(type);
      }
      if (spec.optional || spec.nullable) {
        const toggle = element('label', null, 'ui-label'), check = element('input');
        check.type = 'checkbox'; check.className = 'ui-input';
        check.setAttribute('aria-label', translate(accessibleLabel ?? '使用する'));
        check.checked = current !== undefined && current !== null;
        toggle.append(check, doc.createTextNode(' ' + translate(label ?? '使用する'))); row.append(toggle);
        check.addEventListener('change', () => {
          const next = { ...spec, nullable: false };
          set(check.checked ? initial(next) : spec.nullable ? null : undefined); commit(true);
        });
        if (!check.checked) return;
        spec = { ...spec, optional: false, nullable: false }; label = null;
      }
      if (current === undefined && ['object', 'array'].includes(spec.type)) {
        row.append(button((label ?? '項目') + 'を追加', () => { set(initial(spec)); commit(true); }));
        return;
      }
      if (spec.type === 'object' && object(current)) {
        const group = element('fieldset', null, 'structured-json-group');
        if (label) group.append(element('legend', label));
        row.append(group);
        if (spec.resettable) {
          const reset = button('条件を初期化', () => {
            const confirm = button('初期化を確定', () => { set(initial(spec)); commit(true); });
            const cancel = button('取消', () => { confirm.remove(); cancel.remove(); reset.hidden = false; });
            reset.hidden = true; group.append(confirm, cancel);
          });
          group.append(reset);
        }
        const fields = typeof spec.fields === 'function' ? spec.fields(current) : spec.fields ?? {};
        for (const key of new Set([...Object.keys(fields), ...Object.keys(current)])) {
          if (unsafe(key)) continue;
          const child = fields[key] ?? infer(current[key]);
          render(group, child, () => current[key], next => {
            if (next === undefined) delete current[key]; else current[key] = next;
          }, child.label ?? key, depth + 1);
          if (!Object.hasOwn(fields, key)) group.append(button(translate('削除') + ' ' + key, () => {
            delete current[key]; commit(true);
          }));
        }
        if (!spec.fields) {
          const name = element('input', null, 'ui-input'); name.placeholder = translate('項目名');
          name.setAttribute('aria-label', translate('項目名'));
          group.append(name, button('項目を追加', () => {
            const key = name.value.trim();
            if (!key || unsafe(key) || Object.hasOwn(current, key)) return;
            current[key] = ''; commit(true);
          }));
        }
        return;
      }
      if (spec.type === 'array' && Array.isArray(current)) {
        const group = element('fieldset', null, 'structured-json-group');
        if (label) group.append(element('legend', label));
        row.append(group);
        let selected = Math.min(selections.get(current) ?? 0, Math.max(0, current.length - 1));
        if (current.length > 1) {
          const list = element('div', null, 'settings-order-list');
          orderLists.set(current, list);
          const order = createSettingsListReordering({ rows: list, document: doc, getRows: () => orderLists.get(current), translate, move(from, to) {
            if (moveSettingsListItem(current, from, to)) {
              selections.set(current, selected === from ? to : selected === to ? from
                : from < selected && selected < to ? selected - 1
                  : to < selected && selected < from ? selected + 1 : selected);
              commit(true);
            }
          } });
          current.forEach((entry, index) => {
            const row = element('div', null, 'settings-order-row');
            const choose = button((index + 1) + (entry?.id ? ' / ' + entry.id : ''), () => {
              selections.set(current, index); draw();
            });
            choose.setAttribute('aria-pressed', String(index === selected));
            row.append(order.decorate(row), choose); list.append(row);
          });
          group.append(list);
        }
        if (current.length) {
          const item = element('div', null, 'structured-json-item'); group.append(item);
          render(item, spec.item, () => current[selected], next => { current[selected] = next; }, String(selected + 1), depth + 1);
          item.append(button('削除', () => { current.splice(selected, 1); selections.set(current, Math.max(0, selected - 1)); commit(true); }));
        }
        group.append(button('追加', () => { current.push(initial(spec.item ?? { type: 'string' }));
          selections.set(current, current.length - 1); commit(true); }));
        return;
      }
      if (label) row.append(element('span', label, 'ui-label'));
      let control;
      if (spec.enum || spec.type === 'null' || !spec.fields && spec.type === 'object') {
        control = element('select', null, 'ui-select');
        const choices = spec.enum ?? ['string', 'number', 'boolean', 'object', 'array', 'null'];
        for (const choice of choices) {
          const option = element('option', String(choice)); option.value = String(choice); control.append(option);
        }
        control.value = spec.enum ? String(current) : spec.type;
        control.addEventListener('change', () => {
          const next = spec.enum ? choices.find(x => String(x) === control.value) : initial({ type: control.value });
          set(next); commit(true);
        });
      } else {
        control = element(spec.type === 'string' && spec.multiline ? 'textarea' : 'input', null, 'ui-input');
        if (control.tagName === 'INPUT') control.type = spec.type === 'boolean' ? 'checkbox'
          : ['number', 'integer'].includes(spec.type) ? 'number' : 'text';
        if (spec.min != null) control.min = String(spec.min);
        if (spec.max != null) control.max = String(spec.max);
        if (spec.type === 'integer') control.step = '1';
        else if (spec.type === 'number') control.step = 'any';
        if (spec.type === 'boolean') control.checked = Boolean(current); else control.value = current ?? '';
        control.addEventListener('input', () => {
          if (control.type === 'number' && (control.value === '' || !control.validity.valid)) return;
          set(control.type === 'checkbox' ? control.checked : control.type === 'number' ? Number(control.value) : control.value);
          commit();
        });
      }
      control.setAttribute('aria-label', translate(accessibleLabel ?? '項目'));
      row.append(control);
    }
    render(editor, schema, () => value, next => { value = next; }, null);
  }
  function refresh() {
    if (input.value === lastRaw) return;
    lastRaw = input.value;
    try { value = JSON.parse(input.value); invalid = false; status.hidden = true; }
    catch { invalid = true; }
    draw();
  }
  controllers.set(input, refresh);
  input.addEventListener('input', refresh);
  editor.addEventListener('focusin', refresh);
  const observer = new MutationObserver(() => {
    host.inert = input.disabled;
  });
  host.inert = input.disabled;
  observer.observe(input, { attributes: true, attributeFilter: ['disabled'] });
  refresh();
}
