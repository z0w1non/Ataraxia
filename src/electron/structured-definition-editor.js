import { validateStructuredStateCatalog } from '../domain/structured-state.js';
import { connectSchemaArgumentEditor } from './schema-argument-editor.js';

const types = ['string', 'number', 'integer', 'boolean', 'object', 'array'];
const bounds = { string: ['minLength', 'maxLength'], number: ['minimum', 'maximum'],
  integer: ['minimum', 'maximum'], array: ['minItems', 'maxItems'] };
const labels = { string: '文字列', number: '数値', integer: '整数', boolean: '真偽値', object: 'オブジェクト',
  array: '配列', minLength: '最小文字数', maxLength: '最大文字数', minimum: '最小値',
  maximum: '最大値', minItems: '最小項目数', maxItems: '最大項目数' };
function emptySchema(type) {
  if (type === 'object') return { type, properties: {}, additionalProperties: false };
  if (type === 'array') return { type, items: { type: 'string' } };
  return { type };
}
function emptyValue(schema) {
  if (schema.type === 'object') return Object.fromEntries((schema.required ?? []).map(key => [key, emptyValue(schema.properties[key])]));
  if (schema.type === 'array') return Array.from({ length: Math.min(schema.minItems ?? 0, 256) }, () => emptyValue(schema.items));
  if (schema.type === 'boolean') return false;
  if (schema.type === 'string') return ' '.repeat(Math.min(schema.minLength ?? 0, 4096));
  return schema.minimum ?? 0;
}

export function connectStructuredDefinitionEditor({ container, json, translate }) {
  const document = container.ownerDocument;
  let catalog;
  let supported = true;
  const valueReaders = new Map();
  function node(tag, text, className = '') {
    const item = document.createElement(tag);
    if (text) item.textContent = translate(text);
    if (className) item.className = className;
    return item;
  }
  function field(parent, label, control) {
    const wrapper = node('label', '', 'ui-field');
    wrapper.append(node('span', label, 'ui-label'), control);
    parent.append(wrapper);
  }
  function button(parent, label, action) {
    const item = node('button', label, 'ui-button');
    item.type = 'button'; item.addEventListener('click', action); parent.append(item);
  }
  function write() {
    for (const [definition, reader] of valueReaders) {
      try { definition.initial_value = reader.read().value; } catch { /* Keep the last valid value. */ }
    }
    json.value = JSON.stringify(catalog, null, 2);
  }
  function textField(parent, label, value, update, multiline = false) {
    const input = node(multiline ? 'textarea' : 'input', '', multiline ? 'ui-textarea' : 'ui-input');
    input.value = value ?? '';
    input.addEventListener('input', () => { update(input.value); write(); });
    field(parent, label, input);
  }
  function schemaFields(parent, schema, replace, depth = 0) {
    if (depth > 8) { parent.append(node('p', 'この形式はフォームで編集できません。詳細編集を使用してください。')); return; }
    const select = node('select', '', 'ui-select');
    for (const type of types) { const option = node('option', labels[type]); option.value = type; select.append(option); }
    select.value = schema.type;
    field(parent, '値の型', select);
    select.addEventListener('change', () => { replace(emptySchema(select.value)); write(); render(); });
    for (const key of bounds[schema.type] ?? []) {
      const input = node('input', '', 'ui-input');
      input.type = 'number'; input.step = ['number', 'integer'].includes(schema.type) ? 'any' : '1';
      input.value = schema[key] ?? '';
      input.addEventListener('input', () => {
        if (input.value === '') delete schema[key]; else schema[key] = Number(input.value);
        write();
      });
      field(parent, labels[key], input);
    }
    if (schema.type === 'array') schemaFields(parent, schema.items, next => { schema.items = next; }, depth + 1);
    if (schema.type === 'object') {
      for (const [key, child] of Object.entries(schema.properties)) {
        const group = node('fieldset', '', 'ui-group');
        group.append(node('legend', key)); parent.append(group);
        const required = node('input', '', 'ui-input'); required.type = 'checkbox';
        required.checked = (schema.required ?? []).includes(key);
        field(group, '必須項目', required);
        required.addEventListener('change', () => {
          const keys = new Set(schema.required ?? []);
          if (required.checked) keys.add(key); else keys.delete(key);
          schema.required = [...keys]; write();
        });
        schemaFields(group, child, next => { schema.properties[key] = next; }, depth + 1);
        button(group, '項目を削除', () => {
          delete schema.properties[key]; schema.required = (schema.required ?? []).filter(item => item !== key);
          write(); render();
        });
      }
      const name = node('input', '', 'ui-input'); field(parent, '項目名', name);
      button(parent, '項目を追加', () => {
        const key = name.value.trim();
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u.test(key) || ['__proto__', 'constructor', 'prototype'].includes(key)
            || Object.hasOwn(schema.properties, key)) { name.setCustomValidity(translate('項目名を確認してください。')); name.reportValidity(); return; }
        schema.properties[key] = { type: 'string' }; write(); render();
      });
      name.addEventListener('input', () => name.setCustomValidity(''));
    }
  }
  function render() {
    container.replaceChildren(); valueReaders.clear(); container.hidden = false;
    for (const definition of catalog.definitions) {
      const group = node('fieldset', '', 'ui-group'); group.append(node('legend', definition.name)); container.append(group);
      textField(group, '規則ID', definition.id, value => { definition.id = value; });
      textField(group, '名前', definition.name, value => { definition.name = value; });
      textField(group, '説明', definition.description, value => { definition.description = value; }, true);
      const schemaGroup = node('fieldset', '', 'ui-group'); schemaGroup.append(node('legend', '項目の型と制約')); group.append(schemaGroup);
      schemaFields(schemaGroup, definition.schema, next => { definition.schema = next; });
      const details = node('details', '', 'ui-disclosure'); details.append(node('summary', '初期値', 'ui-disclosure-trigger'));
      const input = node('textarea', '', 'ui-textarea'); input.setAttribute('aria-label', translate('初期値'));
      details.append(input); group.append(details);
      const reader = connectSchemaArgumentEditor({ input, translate });
      reader.load({ type: 'object', properties: { value: definition.schema }, required: ['value'], additionalProperties: false },
        { value: definition.initial_value });
      valueReaders.set(definition, reader);
      button(group, '初期値を型に合わせて設定', () => {
        definition.initial_value = emptyValue(definition.schema); render(); write();
      });
      button(group, '項目を削除', () => {
        catalog.definitions.splice(catalog.definitions.indexOf(definition), 1); render(); write();
      });
    }
    button(container, '項目を追加', () => {
      catalog.definitions.push({ id: '', name: '', description: '', schema: { type: 'string' }, initial_value: '' });
      render(); write();
    });
  }
  function sync() {
    try {
      catalog = JSON.parse(json.value);
      if (!Array.isArray(catalog.definitions) || catalog.definitions.some(def => !def?.schema)) throw new TypeError();
      // 詳細編集で表せない定義はフォームで変更しない。
      validateStructuredStateCatalog(catalog);
      supported = true; render();
    } catch { supported = false; container.hidden = true; }
  }
  json.addEventListener('input', sync);
  return {
    load(value) { json.value = JSON.stringify(value, null, 2); sync(); },
    read() {
      if (!supported) throw new TypeError('Unsupported definition catalog.');
      for (const [definition, reader] of valueReaders) definition.initial_value = reader.read().value;
      write();
      return validateStructuredStateCatalog(JSON.parse(json.value));
    },
  };
}
