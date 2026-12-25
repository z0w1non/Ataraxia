// Saving requires a dedicated user action. Chat messages never populate this editor.
export function createSessionGoalInstructionsUi({ document, api, translate = String, canSave = () => true, onSaved = () => {} } = {}) {
  const el = (tag, label, className) => {
    const node = document.createElement(tag);
    if (label) node.textContent = translate(label);
    if (className) node.className = className;
    return node;
  };
  const panel = el('details', null, 'ui-disclosure'); panel.id = 'session-goal-instructions'; panel.hidden = true;
  panel.append(el('summary', '追加指示'));
  panel.append(el('p', '追加指示を1行ずつ入力して確定します。変更時は実行を停止し、達成根拠を再確認します。'));
  const label = el('label', '追加指示（1行ずつ）', 'ui-label'); label.htmlFor = 'session-goal-instructions-text';
  const input = el('textarea', null, 'ui-textarea'); input.id = label.htmlFor; input.rows = 4; input.maxLength = 8211;
  const save = el('button', '追加指示を確定', 'ui-button'); save.type = 'button';
  const status = el('p'); status.setAttribute('role', 'status');
  panel.append(label, input, save, status);
  let target, saved, generation = 0;
  save.addEventListener('click', async () => {
    if (!target || !saved || save.disabled) return;
    if (!canSave()) { status.textContent = translate('目標と制御設定の変更を先に保存してください。'); return; }
    const token = generation, location = target;
    const instructions = input.value.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
    save.disabled = true;
    try {
      const result = await api.save(location.project, location.session, { revision: saved.revision, version: saved.version, instructions });
      if (token === generation) { saved = result; onSaved(location); }
    } catch { if (token === generation) status.textContent = translate('追加指示を保存できませんでした。最新の状態と入力内容を確認してください。'); }
    finally { if (token === generation) save.disabled = false; }
  });
  return Object.freeze({ panel, async load(project, session, state, draft) {
    const token = ++generation;
    target = saved = undefined; input.value = ''; status.textContent = ''; save.disabled = false;
    panel.hidden = !api || !state?.goal || Boolean(draft); panel.open = false;
    if (panel.hidden) return;
    try {
      const result = await api.get(project, session);
      if (token !== generation || result.revision !== state.revision) return;
      target = { project, session }; saved = result; input.value = result.instructions.join('\n');
    } catch { if (token === generation) panel.hidden = true; }
  } });
}
