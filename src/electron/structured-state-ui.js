import { findStructuredStateDefinitionImpacts } from '../domain/structured-state.js';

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
      catch { status.textContent = translate('入力または版を確認してください。変更は保存されていません。'); }
      finally { submit.disabled = false; }
    });
    row.append(button('キャンセル', () => modal.close('cancel')), submit);
    modal.append(status, row);
  }
  async function manage(trigger) {
    const original = await api.catalog();
    const modal = dialog('構造化状態の定義', trigger);
    modal.dataset.structuredStateDialog = 'catalog';
    const input = editor(modal, '共有定義（JSON）', original);
    let reviewed;
    input.addEventListener('input', () => { reviewed = undefined; });
    actions(modal, async (status) => {
      const candidate = JSON.parse(input.value);
      const impacts = findStructuredStateDefinitionImpacts(original, candidate);
      if (impacts.length && reviewed !== input.value) {
        reviewed = input.value;
        status.textContent = translate('保存値に影響する可能性があります。既存値は保持されます。もう一度保存して確認してください。')
          + ' ' + impacts.join(', ');
        return false;
      }
      await api.saveCatalog(candidate, original);
    });
    modal.showModal(); input.focus();
  }
  async function session(project, id, trigger) {
    const current = await api.get(project, id);
    const modal = dialog('セッションの構造化状態', trigger);
    modal.dataset.structuredStateDialog = 'session';
    const checks = element('fieldset', '', 'ui-group');
    checks.append(element('legend', '使用する定義'));
    const selected = new Set(current.state.selected_ids.filter((key) => current.catalog.definitions.some((entry) => entry.id === key)));
    for (const definition of current.catalog.definitions) {
      const label = element('label', '', 'ui-label');
      const check = element('input', '', 'ui-input');
      check.type = 'checkbox'; check.checked = selected.has(definition.id);
      check.dataset.structuredStateId = definition.id;
      check.addEventListener('change', () => check.checked ? selected.add(definition.id) : selected.delete(definition.id));
      label.append(check, document.createTextNode(' ' + definition.name)); checks.append(label);
    }
    modal.append(checks);
    const input = editor(modal, '選択中の現在値（JSON）', Object.fromEntries(
      Object.entries(current.state.values).filter(([key]) => selected.has(key))));
    if (current.incompatible.length) modal.append(element('p', '定義と互換性のない保存値があります。既存値は保持されます。'));
    actions(modal, async () => {
      const values = JSON.parse(input.value);
      if (!values || typeof values !== 'object' || Array.isArray(values)
          || Object.keys(values).some((key) => !selected.has(key) && !current.state.selected_ids.includes(key))) throw new TypeError();
      const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
        selected.has(key) && JSON.stringify(value) !== JSON.stringify(current.state.values[key])));
      await api.configure(project, id, [...selected], changes, current.state.revision);
    });
    modal.showModal(); input.focus();
  }
  return Object.freeze({ manage, session });
}
