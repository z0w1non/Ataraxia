import { assertJsonSchema } from '../domain/json-schema-validation.js';
import { createSettingsListReordering, moveSettingsListItem } from './settings-list-reordering.js';

const complex = ['$ref', 'allOf', 'anyOf', 'oneOf', 'not', 'patternProperties', 'if', 'then', 'else'];
function supported(schema, depth = 0) {
  if (!schema || typeof schema !== 'object' || depth > 8 || complex.some(key => key in schema)) return false;
  if (schema.enum) return Array.isArray(schema.enum) && schema.enum.every(value =>
    value === null || ['string', 'number', 'boolean'].includes(typeof value));
  if (schema.type === 'object') return schema.properties && typeof schema.properties === 'object'
    && Object.values(schema.properties).every(child => supported(child, depth + 1));
  if (schema.type === 'array') return supported(schema.items, depth + 1);
  return ['string', 'number', 'integer', 'boolean', 'null'].includes(schema.type);
}
function initial(schema) {
  if (Object.hasOwn(schema, 'default')) return structuredClone(schema.default);
  if (schema.enum) return schema.enum[0];
  if (schema.type === 'object') return {};
  if (schema.type === 'array') return [];
  if (schema.type === 'boolean') return false;
  if (schema.type === 'number' || schema.type === 'integer') return schema.minimum ?? 0;
  if (schema.type === 'null') return null;
  return '';
}

// 必須項目の未入力はフォームで補える。型が異なる値や未定義の項目は詳細編集へ残す。
function canEditValue(value, schema) {
  if (value === undefined) return true;
  if (schema.enum) return schema.enum.some(entry => Object.is(entry, value));
  if (schema.type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => Object.hasOwn(schema.properties ?? {}, key)
      && canEditValue(value[key], schema.properties[key]));
  if (schema.type === 'array') return Array.isArray(value) && value.every(item => canEditValue(item, schema.items));
  if (schema.type === 'null') return value === null;
  if (schema.type === 'integer') return Number.isSafeInteger(value);
  return typeof value === schema.type;
}

export function connectSchemaArgumentEditor(options) {
  let editor;
  function getEditor() { return editor ??= createSchemaArgumentEditor(options); }
  return {
    load(schema, initialValue) {
      if (!schema && !editor) { options.input.value = '{}'; return; }
      getEditor().load(schema, initialValue);
    },
    read() { return getEditor().read(); },
  };
}

function createSchemaArgumentEditor({ input, translate, onChange = () => {} }) {
  const document = input.ownerDocument;
  const container = document.createElement('div');
  const note = document.createElement('p');
  note.setAttribute('role', 'status');
  (input.closest('details') ?? input.parentElement).before(container, note);
  let schema;
  let value = {};
  const orderLists = new WeakMap();
  function write() { input.value = JSON.stringify(value, null, 2); onChange(value); }
  function render() {
    container.replaceChildren();
    function draw(parent, definition, current, update, label, required) {
      const row = document.createElement('div');
      row.className = 'ui-field';
      const heading = document.createElement('label');
      heading.className = 'ui-label';
      const title = document.createElement('span');
      title.textContent = definition.title || label;
      heading.append(title);
      row.append(heading);
      parent.append(row);
      if (!required) {
        const enabled = document.createElement('input');
        enabled.type = 'checkbox'; enabled.checked = current !== undefined;
        heading.prepend(enabled);
        enabled.addEventListener('change', () => {
          update(enabled.checked ? initial(definition) : undefined);
          write(); render();
        });
        if (current === undefined) return;
      }
      if (definition.description) {
        const description = document.createElement('small');
        description.textContent = definition.description;
        row.append(description);
      }
      if (definition.type === 'object' && !definition.enum) {
        for (const [key, child] of Object.entries(definition.properties ?? {})) {
          const needed = definition.required?.includes(key) ?? false;
          if (needed && current[key] === undefined) { current[key] = initial(child); write(); }
          draw(row, child, current[key], next => {
            if (next === undefined) delete current[key]; else current[key] = next;
          }, key, needed);
        }
      } else if (definition.type === 'array' && !definition.enum) {
        const list = document.createElement('div');
        orderLists.set(current, list);
        row.append(list);
        const order = createSettingsListReordering({ rows: list, document, getRows: () => orderLists.get(current), translate, move(from, to) {
          if (moveSettingsListItem(current, from, to)) { write(); render(); }
        } });
        current.forEach((item, index) => {
          const itemRow = document.createElement('div');
          const complexItem = ['object', 'array'].includes(definition.items.type);
          itemRow.className = complexItem ? 'schema-array-complex' : 'schema-array-scalar';
          list.append(itemRow); itemRow.append(order.decorate(itemRow));
          let target = itemRow;
          if (complexItem) {
            const details = document.createElement('details'), summary = document.createElement('summary');
            summary.textContent = String(index + 1) + ((item?.name ?? item?.id) ? '：' + (item.name ?? item.id) : '');
            details.append(summary); itemRow.append(details); target = details;
          }
          draw(target, definition.items, item, next => { current[index] = next; }, String(index + 1), true);
          const remove = document.createElement('button');
          remove.type = 'button'; remove.className = 'ui-button'; remove.textContent = translate('項目を削除');
          remove.setAttribute('data-icon', 'trash');
          remove.addEventListener('click', () => { current.splice(index, 1); write(); render(); });
          target.append(remove);
        });
        const add = document.createElement('button');
        add.type = 'button'; add.className = 'ui-button'; add.textContent = translate('項目を追加');
        add.setAttribute('data-icon', 'add');
        add.disabled = current.length >= Math.min(definition.maxItems ?? 256, 256);
        add.addEventListener('click', () => {
          current.push(initial(definition.items)); write(); render();
          if (['object', 'array'].includes(definition.items.type)) {
            orderLists.get(current)?.lastElementChild?.querySelector('details')?.setAttribute('open', '');
          }
        });
        row.append(add);
      } else {
        const control = document.createElement(definition.enum ? 'select' : definition.format === 'multiline' ? 'textarea' : 'input');
        control.className = definition.enum ? 'ui-select' : 'ui-input';
        if (definition.enum) {
          definition.enum.forEach((entry, index) => {
            const option = document.createElement('option');
            option.value = String(index); option.textContent = String(entry); control.append(option);
          });
          control.value = String(definition.enum.findIndex(entry => Object.is(entry, current)));
        } else {
          if (control.tagName !== 'TEXTAREA') control.type = definition.type === 'boolean' ? 'checkbox' : ['number', 'integer'].includes(definition.type)
            ? 'number' : definition.format === 'password' ? 'password' : 'text';
          if (control.type === 'checkbox') control.checked = Boolean(current);
          else control.value = current === null ? '' : String(current);
          if (control.type === 'number') {
            control.step = definition.type === 'integer' ? '1' : 'any';
            if (Number.isFinite(definition.minimum)) control.min = String(definition.minimum);
            if (Number.isFinite(definition.maximum)) control.max = String(definition.maximum);
          }
        }
        control.setAttribute('aria-label', definition.title || label);
        control.addEventListener('input', () => {
          update(definition.enum ? definition.enum[Number(control.value)] : control.type === 'checkbox' ? control.checked
            : control.type === 'number' ? (control.value === '' ? null : Number(control.value)) : control.value);
          write();
        });
        heading.append(control);
      }
    }
    for (const [key, child] of Object.entries(schema.properties ?? {})) {
      const required = schema.required?.includes(key) ?? false;
      if (required && value[key] === undefined) { value[key] = initial(child); write(); }
      draw(container, child, value[key], next => {
        if (next === undefined) delete value[key]; else value[key] = next;
      }, key, required);
    }
  }
  function refresh() {
    try {
      value = JSON.parse(input.value || '{}');
      if (!supported(schema) || schema.type !== 'object' || !canEditValue(value, schema)) throw new TypeError();
      container.hidden = false; note.textContent = ''; render();
    } catch {
      container.hidden = true;
      note.textContent = translate('この形式はフォームで編集できません。詳細編集を使用してください。');
    }
  }
  input.addEventListener('input', refresh);
  return {
    load(next, initialValue) {
      schema = next; input.value = JSON.stringify(initialValue ?? {}, null, 2);
      if (next) refresh(); else { container.hidden = true; note.textContent = ''; }
    },
    read() { const parsed = JSON.parse(input.value); assertJsonSchema(parsed, schema); return parsed; },
  };
}
