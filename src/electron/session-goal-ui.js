import { parseSessionGoalUserRequest } from '../domain/session-goal-user-request.js';
import { createUiDialog } from './ui-control-catalog.js';

export const goalLines = text => text.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);

export function createSessionGoalUi({ document, api, layer, translate = String, notify = () => {}, onPermissionRequired = () => {} }) {
  const dialog = createUiDialog(document);
  dialog.id = 'session-goal-dialog';
  dialog.setAttribute('aria-labelledby', 'session-goal-title');
  dialog.setAttribute('aria-describedby', 'session-goal-description');
  layer.append(dialog);
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = translate(text);
    if (className) node.className = className;
    return node;
  };
  const button = (id, label, handler) => {
    const node = el('button', label, 'ui-button'); node.id = id; node.type = 'button';
    node.addEventListener('click', handler); return node;
  };
  const field = (id, label, maxLength, rows) => {
    const wrapper = el('div', null, 'ui-field');
    const name = el('label', label, 'ui-label'); name.htmlFor = id;
    const input = el('textarea', null, 'ui-textarea'); input.id = id; input.maxLength = maxLength; input.rows = rows;
    wrapper.append(name, input); return { wrapper, input };
  };
  let target, state, request, opener, generation = 0, busy = false, confirmingClear = false, dirty = false;
  const title = el('h3', 'セッション目標'); title.id = 'session-goal-title';
  const description = el('p'); description.id = 'session-goal-description';
  const original = field('session-goal-original', '目標原文', 32768, 6);
  const conditions = field('session-goal-conditions', '達成条件（1行ずつ）', 32768, 4);
  const constraints = field('session-goal-constraints', '制約（1行ずつ）', 32768, 4);
  const status = el('p'); status.id = 'session-goal-status'; status.setAttribute('role', 'status');
  const actions = el('div', null, 'quick-request-actions');
  const close = button('session-goal-close', 'キャンセル', () => dialog.close());
  const save = button('session-goal-save', '保存する', () => void perform('save'));
  const clear = button('session-goal-clear', '目標を解除', () => void perform('clear'));
  const mode = button('session-goal-mode', '目標達成モードを有効にする', () => void perform('mode'));
  const approvals = button('session-goal-approvals', '権限の承認を確認', () => onPermissionRequired(target, approvals));
  approvals.hidden = true;
  actions.append(close, clear, mode, approvals, save);
  dialog.append(title, description, original.wrapper, conditions.wrapper, constraints.wrapper, status, actions);
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => { generation++; target = state = request = undefined; busy = false; opener?.focus(); });
  const goalValue = () => ({ original: original.input.value.trim(), conditions: goalLines(conditions.input.value),
    constraints: goalLines(constraints.input.value) });
  for (const item of [original, conditions, constraints]) item.input.addEventListener('input', () => { dirty = true; });
  function setControls() {
    const action = request?.parsed.action;
    const editing = !request || ['set', 'edit', 'set-and-enable'].includes(action) || (action === 'enable' && !state.goal);
    for (const item of [original, conditions, constraints]) { item.wrapper.hidden = !editing; item.input.disabled = busy; }
    save.hidden = false;
    clear.hidden = Boolean(request) || !state.goal;
    mode.hidden = Boolean(request) || !state.goal;
    mode.textContent = translate(state.mode_enabled ? '目標達成モードを無効にする' : '目標達成モードを有効にする');
    save.textContent = translate(request ? '依頼を確認して実行' : '保存する');
    for (const item of [save, clear, mode, close]) item.disabled = busy;
  }
  async function open(project, session, trigger, draft) {
    const token = ++generation;
    target = { project, session }; opener = trigger; request = undefined; state = undefined; confirmingClear = dirty = false;
    approvals.hidden = true;
    try {
      const result = await api.get(project, session);
      if (token !== generation) return;
      state = result;
      if (draft) request = { original: draft, parsed: parseSessionGoalUserRequest(draft) };
      if (request && !request.parsed) { target = undefined; return; }
      const goal = state.goal;
      original.input.value = request?.parsed.goalText || goal?.original || '';
      const reuseClauses = !request?.parsed.goalText || request.parsed.action === 'edit';
      conditions.input.value = (reuseClauses ? goal?.conditions ?? [] : []).join('\n');
      constraints.input.value = (reuseClauses ? goal?.constraints ?? [] : []).join('\n');
      description.textContent = translate(request ? '依頼内容を確認してから実行します。' : '目標を保存しても目標達成モードは自動で有効になりません。');
      if (request) description.textContent += ' ' + request.original.split(/\r?\n/u)[0];
      status.textContent = ''; clear.textContent = translate('目標を解除'); setControls();
      if (!dialog.open) dialog.showModal();
      if (!original.wrapper.hidden) original.input.focus(); else save.focus();
    } catch { if (token === generation) notify(translate('目標を読み込めませんでした。')); }
  }
  async function perform(kind) {
    if (!target || !state || busy) return;
    if (kind === 'mode' && dirty) { status.textContent = translate('目標の変更を保存してからモードを切り替えてください。'); return; }
    if (kind === 'clear' && !confirmingClear) {
      confirmingClear = true; clear.textContent = translate('解除を確定');
      status.textContent = translate('目標を解除します。会話と成果物は保持されます。'); return;
    }
    const { project, session } = target, token = generation;
    const goal = goalValue();
    let action = request?.parsed.action;
    if (action === 'enable' && !state.goal) action = 'set-and-enable';
    const needsGoal = kind === 'save' && (!request || ['set', 'edit', 'set-and-enable'].includes(action));
    if (needsGoal && !goal.original) { status.textContent = translate('目標原文を入力してください。'); original.input.focus(); return; }
    busy = true; setControls();
    try {
      let result;
      if (request) {
        result = await api.request(project, session, { action, revision: state.revision, original: request.original,
          ...(['set', 'edit', 'set-and-enable'].includes(action) ? { goal } : {}) });
      } else if (kind === 'clear') result = await api.clear(project, session, state.revision);
      else if (kind === 'mode') result = await api.mode(project, session, !state.mode_enabled, state.revision);
      else result = await (state.goal ? api.edit(project, session, goal, state.revision) : api.set(project, session, goal, state.revision));
      if (token !== generation) return;
      const completedRequest = request?.original;
      state = result; notify(translate('セッション目標を更新しました。'), { project, session, completedRequest });
      dialog.close();
    } catch (error) {
      if (token === generation && (error?.code === 'AGENT_PERMISSION_CONFIRM' || String(error?.message).includes('AGENT_PERMISSION_CONFIRM'))) {
        approvals.hidden = false;
        status.textContent = translate('権限を承認してから、依頼をもう一度確定してください。');
      } else if (token === generation) status.textContent = translate('目標を更新できませんでした。閉じて最新の状態を読み直してください。');
    } finally { if (token === generation) { busy = false; if (state) setControls(); } }
  }
  return Object.freeze({ open });
}
