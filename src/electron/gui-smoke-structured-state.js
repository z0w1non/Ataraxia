export async function inspectStructuredStateSmoke(project, session) {
  const wait = async (predicate) => {
    const deadline = Date.now() + 5000;
    do {
      const value = predicate();
      if (value) return value;
      await new Promise((resolve) => setTimeout(resolve, 20));
    } while (Date.now() < deadline);
    throw new Error('Structured state GUI condition timed out.');
  };
  const api = window.ataraxia.structuredState;
  const original = await api.catalog();
  const definitions = [
    { id: 'progress', name: '作業進捗', description: '合成検証', schema: { type: 'integer', minimum: 0, maximum: 100 }, initial_value: 0 },
    { id: 'affinity', name: '関係', description: '合成検証', schema: { type: 'string', maxLength: 20 }, initial_value: 'neutral' },
  ];
  const toggle = document.querySelector('#settings-view-toggle');
  const projects = [];
  let saved;
  let character;
  try {
    if (document.querySelector('#settings-panel').hidden) toggle.click();
    document.querySelector('#settings-tab-structured-state').click();
    const catalogEditor = await wait(() => document.querySelector('#structured-state-editor #structured-state-save')?.closest('#structured-state-editor'));
    // フォームから新規定義を作り、型変更後に初期値が保存できることを確認する。
    const findButton = (root, label) => [...root.querySelectorAll('button')].filter(node => node.textContent === label).at(-1);
    findButton(catalogEditor, '項目を追加').click();
    const groups = [...catalogEditor.querySelectorAll('fieldset')].filter(group =>
      [...group.querySelectorAll('label')].some(label => label.textContent === '規則ID'));
    const group = groups.at(-1);
    group.querySelector('details.structured-definition-details').open = true;
    const designFields = [...group.querySelectorAll(':scope > .structured-definition-details > .structured-json-form > .structured-design-field')];
    const inputLefts = designFields.map(field => field.querySelector('input, textarea, select').getBoundingClientRect().left);
    const sameRow = designFields.every(field => {
      const label = field.querySelector('.ui-label').getBoundingClientRect();
      const control = field.querySelector('input, textarea, select').getBoundingClientRect();
      return Math.abs(label.top - control.top) < 24 && control.left > label.left;
    });
    const wide = group.querySelector('.structured-definition-details').getBoundingClientRect().width > 512;
    if (designFields.length < 3 || (wide && (!sameRow || Math.max(...inputLefts) - Math.min(...inputLefts) > 1))) {
      throw new Error('Structured design fields are not aligned.');
    }
    const fill = (label, value) => {
      const input = [...group.querySelectorAll('label')].find(node => node.textContent === label).querySelector('input');
      input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    fill('規則ID', 'form_check'); fill('名前', '合成フォーム検証');
    const type = [...group.querySelectorAll('select')][0];
    type.focus();
    type.value = 'integer'; type.dispatchEvent(new Event('change', { bubbles: true }));
    const updatedGroup = [...catalogEditor.querySelectorAll('.structured-definition-row')].at(-1);
    const updatedDetails = updatedGroup?.querySelector('.structured-definition-details');
    const handleRect = updatedGroup?.querySelector('.settings-reorder-handle')?.getBoundingClientRect();
    const summaryRect = updatedDetails?.querySelector('summary')?.getBoundingClientRect();
    if (!updatedDetails?.open || !handleRect || !summaryRect
        || Math.abs((handleRect.top + handleRect.bottom) - (summaryRect.top + summaryRect.bottom)) > 4) {
      throw new Error('Structured definition disclosure or reorder alignment changed.');
    }
    catalogEditor.querySelector('#structured-state-save').click();
    await wait(() => !catalogEditor.querySelector('#structured-state-save').disabled);
    const formCatalog = await api.catalog();
    saved = formCatalog;
    const formSaved = formCatalog.definitions.some(entry => entry.id === 'form_check' && entry.initial_value === 0);
    if (!formSaved) throw new Error('Structured state form save failed.');
    // 詳細編集で合成定義を読み込み、その後はフォームを操作する。
    const catalogJson = catalogEditor.querySelector('details > .ui-field textarea');
    catalogJson.value = JSON.stringify({ schema_version: 1, definitions });
    catalogJson.dispatchEvent(new Event('input', { bubbles: true }));
    catalogEditor.querySelector('#structured-state-save').click();
    await wait(() => !catalogEditor.querySelector('#structured-state-save').disabled);
    if (catalogEditor.querySelector(':scope > [role="status"]')?.textContent.includes('もう一度保存')) {
      catalogEditor.querySelector('#structured-state-save').click();
    }
    await wait(() => catalogEditor.querySelector(':scope > [role="status"]')?.textContent
      && !catalogEditor.querySelector('#structured-state-save').disabled);
    saved = await api.catalog();
    const catalogSaved = saved.definitions.length === 2;
    if (!catalogSaved) throw new Error('Structured state catalog save failed.');
    document.querySelector('#settings-close').click();
    const row = [...document.querySelectorAll('#project-list [data-session-select]')]
      .find((node) => node.dataset.sessionId === session)?.closest('li');
    row.querySelector('[data-session-actions-trigger]').click();
    const action = await wait(() => row.querySelector('[data-session-structured-state]'));
    action.click();
    const sessionDialog = await wait(() => document.querySelector('[data-structured-state-dialog="session"][open]'));
    const check = sessionDialog.querySelector('[data-structured-state-id="affinity"]');
    check.click();
    const affinity = sessionDialog.querySelector('[data-structured-state-value="affinity"] input[type="text"]');
    affinity.value = 'friendly';
    affinity.dispatchEvent(new Event('input', { bubbles: true }));
    sessionDialog.querySelector('.dialog-actions button:last-child').click();
    await wait(() => !sessionDialog.isConnected);
    const selected = await api.get(project, session);
    const guiSaved = selected.state.selected_ids.includes('affinity') && selected.state.values.affinity === 'friendly';
    await api.configure(project, session, [], {}, selected.state.revision);
    const suffix = String(Date.now()).slice(-8);
    const names = ['StateA' + suffix, 'StateB' + suffix];
    for (const name of names) { await window.ataraxia.projects.create(name); projects.push(name); }
    const first = await window.ataraxia.sessions.create(names[0], '進捗');
    const second = await window.ataraxia.sessions.create(names[0], '別セッション');
    const third = await window.ataraxia.sessions.create(names[1], 'ロールプレイ');
    await api.configure(names[0], first.id, ['progress'], {}, 0);
    await api.configure(names[0], second.id, ['progress', 'affinity'], { affinity: 'friendly' }, 0);
    await api.configure(names[1], third.id, ['affinity'], {}, 0);
    character = await window.ataraxia.roleplay.save({ kind: 'character', name: '合成キャラクター',
      description: '合成検証' });
    await window.ataraxia.roleplay.setSession(names[1], third.id, { character: character.id });
    const firstState = await api.get(names[0], first.id);
    let rejected = false;
    try { await api.configure(names[0], first.id, ['progress'], { progress: 101 }, firstState.state.revision); }
    catch { rejected = true; }
    const afterReject = await api.get(names[0], first.id);
    const workflow = await window.ataraxia.conversation.runWorkflow(names[0], first.id, '合成進捗を更新');
    const after = await api.get(names[0], first.id);
    const nextWorkflow = await window.ataraxia.conversation.runWorkflow(names[0], first.id, '次の合成進捗を更新');
    const roleplay = await window.ataraxia.conversation.runWorkflow(names[1], third.id, '合成関係を更新');
    const next = await api.get(names[0], first.id);
    const other = await api.get(names[0], second.id);
    const cross = await api.get(names[1], third.id);
    return { catalogSaved: catalogSaved && formSaved, guiSaved, rejectedUnchanged: rejected && JSON.stringify(afterReject.state) === JSON.stringify(firstState.state),
      workflowApplied: workflow.structured_state_update === 'applied' && after.state.values.progress === 42,
      nextExecutionObserved: nextWorkflow.structured_state_update === 'applied' && next.state.values.progress === 43,
      roleplayApplied: roleplay.structured_state_update === 'applied' && cross.state.values.affinity === 'friendly',
      isolated: other.state.values.progress === 0 && other.state.values.affinity === 'friendly'
        && !Object.hasOwn(cross.state.values, 'progress') };
  } finally {
    for (const name of projects) await window.ataraxia.projects.delete(name);
    if (character) await window.ataraxia.roleplay.remove(character.kind, character.id);
    if (saved) await api.saveCatalog(original, saved);
    if (!document.querySelector('#settings-panel').hidden) document.querySelector('#settings-close').click();
  }
}
