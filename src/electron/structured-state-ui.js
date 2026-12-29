import { findStructuredStateDefinitionImpacts } from '../domain/structured-state.js';
import { connectSchemaArgumentEditor } from './schema-argument-editor.js';
import { connectStructuredDefinitionEditor } from './structured-definition-editor.js';

export function structuredStateSaveFeedback(error, translate) {
  const fieldErrors = {
    STRUCTURED_STATE_RULE_ID: '規則IDは半角英数字で始まる64文字以内の英数字、ピリオド、ハイフン、アンダースコアにしてください。',
    STRUCTURED_STATE_DUPLICATE_ID: '規則IDが重複しています。異なるIDを指定してください。',
    STRUCTURED_STATE_NAME: '名前は必須です。128文字以内で入力してください。',
  };
  if (Object.hasOwn(fieldErrors, error?.code)) return `${translate(fieldErrors[error.code])} (${error.index})`;
  if (error?.code === 'STRUCTURED_STATE_INITIAL_VALUE') {
    return `${translate('初期値が型または制約に一致しません。')} (${error.index})`;
  }
  if (error?.code === 'STRUCTURED_STATE_STALE' || /Structured state has changed|Structured state revision has changed/u.test(error?.message ?? '')) {
    return translate('定義が変更されています。画面を開き直してから編集してください。変更は保存されていません。');
  }
  if (error?.code === 'STRUCTURED_STATE_INVALID' || error instanceof SyntaxError) {
    return translate('規則ID、名前、型の制約、初期値を確認してください。変更は保存されていません。');
  }
  return translate('保存できませんでした。変更は保存されていません。');
}

export function createStructuredStateUi({ document, api, translate }) {
  function element(tag, text, className = '') {
    const node = document.createElement(tag);
    if (text) node.textContent = translate(text);
    if (className) node.className = className;
    return node;
  }
  function dialog(title, trigger) {
    const modal = element('dialog', '', 'ui-dialog');
    const heading = element('h3', title);
    heading.id = 'structured-state-dialog-title';
    modal.setAttribute('aria-labelledby', heading.id);
    modal.append(heading);
    document.querySelector('#dialog-layer').append(modal);
    modal.addEventListener('close', () => { modal.remove(); trigger?.focus(); }, { once: true });
    return modal;
  }
  function button(text, action) {
    const node = element('button', text, 'ui-button');
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }
  function editor(modal, labelText, value) {
    const field = element('div', '', 'ui-field');
    const label = element('label', labelText, 'ui-label');
    const input = element('textarea', '', 'ui-textarea');
    input.id = 'structured-state-json';
    label.htmlFor = input.id;
    input.rows = 14; input.maxLength = 1048576; input.spellcheck = false;
    input.value = JSON.stringify(value, null, 2);
    field.append(label, input); modal.append(field);
    return input;
  }
  function actions(modal, save) {
    const status = element('p');
    status.setAttribute('role', 'status');
    const row = element('div', '', 'dialog-actions');
    const submit = button('保存する', async () => {
      submit.disabled = true;
      try { if (await save(status) !== false) modal.close('saved'); }
      catch (error) { status.textContent = structuredStateSaveFeedback(error, translate); }
      finally { submit.disabled = false; }
    });
    row.append(button('キャンセル', () => modal.close('cancel')), submit);
    modal.append(status, row);
  }
  async function mountCatalog(container) {
    let original = await api.catalog();
    const input = editor(container, '共有定義（JSON）', original);
    const field = input.parentElement;
    const details = element('details', '', 'ui-disclosure');
    details.append(element('summary', '詳細編集', 'ui-disclosure-trigger'), field);
    const fields = element('div');
    container.append(fields, details);
    const definitionEditor = connectStructuredDefinitionEditor({ container: fields, json: input, translate });
    definitionEditor.load(original);
    let reviewed;
    input.addEventListener('input', () => { reviewed = undefined; });
    const status = element('p');
    status.setAttribute('role', 'status');
    const save = button('保存する', async () => {
      save.disabled = true;
      try {
        const candidate = definitionEditor.read();
        const impacts = findStructuredStateDefinitionImpacts(original, candidate);
        if (impacts.length && reviewed !== input.value) {
          reviewed = input.value;
          status.textContent = translate('保存値に影響する可能性があります。既存値は保持されます。もう一度保存して確認してください。')
            + ' ' + impacts.join(', ');
          return;
        }
        original = await api.saveCatalog(candidate, original);
        reviewed = undefined;
        status.textContent = translate('設定を保存しました。');
      } catch (error) {
        status.textContent = structuredStateSaveFeedback(error, translate);
      } finally { save.disabled = false; }
    });
    save.id = 'structured-state-save';
    container.append(status, save);
  }
  async function session(project, id, trigger) {
    const current = await api.get(project, id);
    const modal = dialog('セッションの構造化状態', trigger);
    modal.dataset.structuredStateDialog = 'session';
    const checks = element('fieldset', '', 'ui-group');
    checks.append(element('legend', '使用する定義'));
    const selected = new Set(current.state.selected_ids.filter((key) => current.catalog.definitions.some((entry) => entry.id === key)));
    const editors = new Map();
    const valuesArea = element('div');
    function showValue(definition, visible) {
      let entry = editors.get(definition.id);
      if (!entry && visible) {
        const section = element('fieldset', '', 'ui-group');
        section.dataset.structuredStateValue = definition.id;
        section.append(element('legend'));
        section.firstChild.textContent = definition.name;
        const details = element('details', '', 'ui-disclosure');
        details.append(element('summary', '詳細編集', 'ui-disclosure-trigger'));
        const input = element('textarea', '', 'ui-textarea');
        input.setAttribute('aria-label', definition.name);
        details.append(input);
        section.append(details);
        valuesArea.append(section);
        const editor = connectSchemaArgumentEditor({ input, translate });
        const value = structuredClone(current.state.values[definition.id] ?? definition.initial_value);
        editor.load({ type: 'object', properties: { value: definition.schema }, required: ['value'],
          additionalProperties: false }, { value });
        entry = { section, input, editor, original: JSON.stringify(value) };
        editors.set(definition.id, entry);
      }
      if (entry) entry.section.hidden = !visible;
    }
    for (const definition of current.catalog.definitions) {
      const label = element('label', '', 'ui-label');
      const check = element('input', '', 'ui-input');
      check.type = 'checkbox'; check.checked = selected.has(definition.id);
      check.dataset.structuredStateId = definition.id;
      check.addEventListener('change', () => {
        if (check.checked) selected.add(definition.id); else selected.delete(definition.id);
        showValue(definition, check.checked);
      });
      label.append(check, document.createTextNode(' ' + definition.name)); checks.append(label);
      if (check.checked) showValue(definition, true);
    }
    modal.append(checks, valuesArea);
    if (current.incompatible.length) modal.append(element('p', '定義と互換性のない保存値があります。既存値は保持されます。'));
    actions(modal, async () => {
      const changes = {};
      for (const [key, entry] of editors) {
        if (!selected.has(key)) continue;
        const raw = JSON.parse(entry.input.value);
        if (JSON.stringify(raw.value) === entry.original) continue;
        changes[key] = entry.editor.read().value;
      }
      await api.configure(project, id, [...selected], changes, current.state.revision);
    });
    modal.showModal(); checks.querySelector('input')?.focus();
  }
  return Object.freeze({ mountCatalog, session });
}
