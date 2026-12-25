import { parseSessionGoalUserRequest } from '../domain/session-goal-user-request.js';
import { createUiDialog } from './ui-control-catalog.js';
import { createSessionGoalBindingsUi } from './session-goal-bindings-ui.js';
import { createSessionGoalInstructionsUi } from './session-goal-instructions-ui.js';

export const goalLines = text => text.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);

export function formatSessionGoalResult({ status, reason } = {}, translate = String) {
  if (!['complete', 'paused'].includes(status)) return '';
  const reasons = { evidence_required: '根拠の確認が必要', user_input: '利用者の判断が必要',
    permission_required: '権限の承認が必要', execution_failed: '実行失敗', completed: '目標達成',
    requests_limit: '依頼回数の上限', elapsed_minutes_limit: '実行時間の上限', no_progress_limit: '進捗なしの上限',
    same_failure_limit: '同一失敗の上限', manual_stop: '利用者による停止', not_ready: '未開始' };
  return [translate(status === 'complete' ? '目標達成' : '一時停止'),
    status === 'paused' && reasons[reason] && translate(reasons[reason])].filter(Boolean).join(' · ');
}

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
  let target, state, request, opener, generation = 0, busy = false, opening = false, confirmingClear = false, dirty = false;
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
  let control, controlDirty = false;
  const controlPanel = el('details', null, 'ui-disclosure');
  const bindingsUi = createSessionGoalBindingsUi({ document, api: api.bindings, translate });
  const instructionsUi = createSessionGoalInstructionsUi({ document, api: api.instructions, translate,
    canSave: () => !dirty && !controlDirty && !busy,
    onSaved: location => { notify(translate('追加指示を更新しました。'), location); dialog.close(); } });
  controlPanel.id = 'session-goal-control';
  const controlHeading = el('summary', '目標達成の制御と進捗');
  controlPanel.append(controlHeading);
  const controlStatus = el('p'); controlStatus.setAttribute('role', 'status');
  const limitFields = {};
  const limits = [['requests', '自動依頼回数'], ['elapsed_minutes', '累積実行時間（分）'],
    ['no_progress', '進捗なしの連続回数'], ['same_failure', '同一失敗の連続回数']];
  for (const [key, label] of limits) {
    const wrapper = el('div', null, 'ui-field');
    const enabled = el('input', null, 'ui-input'); enabled.type = 'checkbox'; enabled.id = 'session-goal-limit-' + key;
    const name = el('label', label, 'ui-label'); name.htmlFor = enabled.id;
    const value = el('input', null, 'ui-input'); value.type = 'number'; value.min = '1'; value.max = '1000000';
    value.id = enabled.id + '-value'; value.setAttribute('aria-label', translate(label));
    enabled.addEventListener('change', () => { controlDirty = true; });
    value.addEventListener('input', () => { controlDirty = true; });
    wrapper.append(name, enabled, value); controlPanel.append(wrapper); limitFields[key] = { enabled, value };
  }
  const restart = el('input', null, 'ui-input'); restart.type = 'checkbox'; restart.id = 'session-goal-restart';
  restart.addEventListener('change', () => { controlDirty = true; });
  const restartLabel = el('label', '再起動後に自動再開する', 'ui-label'); restartLabel.htmlFor = restart.id;
  const restartField = el('div', null, 'ui-field'); restartField.append(restartLabel, restart);
  const configure = button('session-goal-control-save', '上限と再開設定を保存', () => void controlAction('configure'));
  const stop = button('session-goal-stop', '一時停止', () => void controlAction('stop'));
  const resume = button('session-goal-resume', '再開', () => void controlAction('resume'));
  const refresh = button('session-goal-refresh', '進捗を更新', () => void controlAction('refresh'));
  const progress = el('div'); progress.id = 'session-goal-progress';
  controlPanel.append(restartField, configure, stop, resume, refresh, controlStatus, progress);
  controlPanel.hidden = true;
  dialog.append(title, description, original.wrapper, conditions.wrapper, constraints.wrapper, instructionsUi.panel, controlPanel, bindingsUi.panel, status, actions);
  function renderControl(preserveDraft = false) {
    controlPanel.hidden = !state?.goal || Boolean(request) || !control;
    if (controlPanel.hidden) return;
    if (!preserveDraft) {
      for (const [key] of limits) {
        limitFields[key].enabled.checked = control.limits[key].enabled;
        limitFields[key].value.value = String(control.limits[key].value);
      }
      restart.checked = control.restart_auto_resume;
      controlDirty = false;
    }
    const labels = { ready: '実行待ち', running: '実行中', paused: '一時停止', stopped: '手動停止' };
    const reasons = { not_started: '未開始', manual_stop: '利用者による停止', mode_disabled: 'モード無効',
      goal_changed: '目標変更', restart: '再起動', interrupted: '中断', requests_limit: '依頼回数の上限',
      elapsed_minutes_limit: '実行時間の上限', no_progress_limit: '進捗なしの上限', same_failure_limit: '同一失敗の上限',
      evidence_required: '根拠の確認が必要', user_input: '利用者の判断が必要', permission_required: '権限の承認が必要',
      completed: '目標達成', execution_failed: '実行失敗' };
    controlStatus.textContent = [translate(labels[control.status] ?? control.status),
      control.reason && translate(reasons[control.reason] ?? control.reason),
      ...limits.map(([key, label]) => translate(label) + ' ' + (key === 'elapsed_minutes' ? Math.floor(control.usage.elapsed_ms / 60000) : control.usage[key])
        + ' / ' + (control.limits[key].enabled ? control.limits[key].value : '—'))].filter(Boolean).join(' · ');
    stop.disabled = control.status === 'stopped';
    resume.disabled = !state.mode_enabled || control.status === 'running' || control.status === 'ready';
    progress.replaceChildren();
    const savedHistory = state.progress?.goal_assessment_history;
    const history = Array.isArray(savedHistory) && savedHistory.length ? savedHistory
      : (state.progress?.goal_assessment ? [state.progress.goal_assessment] : []);
    if (!history.length) progress.append(el('p', '判定履歴はまだありません。'));
    for (const [index, entry] of history.entries()) {
      const assessment = entry.assessment;
      if (!assessment) continue;
      const detail = el('details', null, 'ui-disclosure');
      const summary = el('summary'); summary.textContent = translate('判定') + ' ' + (history.length - index); detail.append(summary);
      const line = text => { const node = el('p'); node.textContent = text; detail.append(node); };
      line(translate('状態') + ' · ' + translate(({ complete: '完了', continue: '継続', paused: '一時停止' })[assessment.status] ?? assessment.status));
      for (const item of assessment.criteria ?? []) {
        line(item.text + ' · ' + translate(item.status === 'satisfied' ? '達成' : '未達')
          + (item.evidence_ids?.length ? ' · ' + translate('根拠') + ' ' + item.evidence_ids.map(id => {
            const bundle = state.progress?.goal_evidence;
            const evidence = bundle && bundle.version === entry.evidence_version ? bundle.evidence?.find(item => item.id === id) : null;
            return evidence ? [id, evidence.kind, evidence.outcome].join(' / ') : id;
          }).join(', ') : ''));
      }
      if (assessment.remaining?.length) line(translate('残作業') + ' · ' + assessment.remaining.join(', '));
      if (assessment.work_ids?.length) line(translate('実行可能な作業') + ' · ' + assessment.work_ids.join(', '));
      for (const blocker of assessment.blockers ?? []) line([blocker.criterion_id, blocker.reason, blocker.resume_condition].join(' · '));
      progress.append(detail);
    }
  }
  async function controlAction(kind) {
    if (!target || !control || busy) return;
    if (kind === 'refresh' && (dirty || controlDirty)) {
      controlStatus.textContent = translate('変更を保存してから進捗を更新してください。'); return;
    }
    let settings;
    if (kind === 'configure') {
      const values = {};
      for (const [key] of limits) {
        const raw = limitFields[key].value.value, value = Number(raw);
        if (!/^\d+$/u.test(raw) || !Number.isSafeInteger(value) || value < 1 || value > 1000000) {
          controlStatus.textContent = translate('上限には1から1000000の整数を入力してください。'); return;
        }
        values[key] = { enabled: Boolean(limitFields[key].enabled.checked), value };
      }
      settings = { limits: values, restart_auto_resume: Boolean(restart.checked) };
    }
    const { project, session } = target, token = generation;
    const expected = { goalRevision: control.goal_revision, controlRevision: control.revision };
    busy = true;
    for (const node of [configure, stop, resume, refresh]) node.disabled = true;
    try {
      let next;
      if (kind === 'refresh') {
        const latest = await api.get(project, session);
        if (latest.revision !== state.revision) throw new Error('stale');
        next = await api.control.get(project, session);
        if (token !== generation) return;
        state = latest;
      } else if (kind === 'configure') next = await api.control.configure(project, session, settings, expected);
      else next = await api.control[kind](project, session, expected);
      if (token !== generation) return;
      control = next; renderControl(controlDirty && kind !== 'configure');
    } catch {
      if (token === generation) controlStatus.textContent = translate('制御状態を更新できませんでした。最新の状態を読み直してください。');
    } finally {
      if (token === generation) {
        busy = false; configure.disabled = refresh.disabled = false;
        stop.disabled = control.status === 'stopped';
        resume.disabled = !state.mode_enabled || control.status === 'running' || control.status === 'ready';
      }
    }
  }
  dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  dialog.addEventListener('close', () => {
    // close イベントが再表示より遅れて届いた場合、新しい編集対象を破棄しない。
    if (dialog.open || opening) return;
    generation++; target = state = request = undefined; busy = false; void bindingsUi.load(); void instructionsUi.load(); opener?.focus();
  });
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
    opening = true;
    target = { project, session }; opener = trigger; request = undefined; state = control = undefined;
    confirmingClear = dirty = controlDirty = false; controlPanel.hidden = true; controlPanel.open = false;
    approvals.hidden = true;
    try {
      const result = await api.get(project, session);
      if (token !== generation) return;
      state = result;
      let controlUnavailable = false;
      if (state.goal && api.control && !draft) {
        try { control = await api.control.get(project, session); }
        catch { control = undefined; controlUnavailable = true; }
        if (token !== generation) return;
      }
      if (draft) request = { original: draft, parsed: parseSessionGoalUserRequest(draft) };
      if (request && !request.parsed) { target = undefined; return; }
      await bindingsUi.load(project, session, state, draft);
      await instructionsUi.load(project, session, state, draft);
      if (token !== generation) return;
      const goal = state.goal;
      original.input.value = request?.parsed.goalText || goal?.original || '';
      const reuseClauses = !request?.parsed.goalText || request.parsed.action === 'edit';
      conditions.input.value = (reuseClauses ? goal?.conditions ?? [] : []).join('\n');
      constraints.input.value = (reuseClauses ? goal?.constraints ?? [] : []).join('\n');
      description.textContent = translate(request ? '依頼内容を確認してから実行します。' : '目標を保存しても目標達成モードは自動で有効になりません。');
      if (request) description.textContent += ' ' + request.original.split(/\r?\n/u)[0];
      status.textContent = controlUnavailable ? translate('制御状態を更新できませんでした。最新の状態を読み直してください。') : '';
      clear.textContent = translate('目標を解除'); setControls(); renderControl();
      if (!dialog.open) dialog.showModal();
      if (!original.wrapper.hidden) original.input.focus(); else save.focus();
    } catch { if (token === generation) notify(translate('目標を読み込めませんでした。')); }
    finally { if (token === generation) opening = false; }
  }
  async function perform(kind) {
    if (!target || !state || busy) return;
    if (controlDirty) { status.textContent = translate('上限と再開設定を保存してから目標を変更してください。'); return; }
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
