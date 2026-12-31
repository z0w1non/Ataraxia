import { AGENT_PERMISSION_OPERATIONS } from '../domain/agent-permission.js';
import { createUiDialog } from './ui-control-catalog.js';

const labels = Object.fromEntries(AGENT_PERMISSION_OPERATIONS.map((operation, index) => [operation, [
  'ファイル読取', 'ファイル検索', 'ファイル作成', 'ファイル編集', 'ファイル移動', 'ファイル削除',
  'コマンド実行', 'プロセス起動', 'プロセス停止', '外部取得', '外部送信', 'API呼び出し', 'MCP呼び出し',
  'セッション参照', 'セッション作成', 'セッション削除', 'プロジェクト作成', 'プロジェクト削除',
  'モデル変更', 'ツール変更', '並列実行', '自律実行', '設定変更', '権限変更',
  '目標設定', '目標変更', '目標解除', '目標達成モード有効化', '目標達成モード無効化', '目標上限変更', '目標の自動依頼送信',
][index]]));
const decisions = { allow: '許可', confirm: '確認', deny: '拒否', inherit: '継承' };
const presetLabels = { conversation: '会話専用', 'read-only': '読み取り専用', cautious: '慎重',
  standard: '標準', autonomous: '自律作業', full: 'フルアクセス' };
const sources = { application: '全体', project: 'プロジェクト', session: 'セッション', locked: '上位ロック',
  invalid: '無効', isolation: '実行環境の制約' };
const selectors = ['pathPrefix', 'extension', 'commandId', 'endpoint', 'dataType', 'server', 'tool', 'owner'];
const specific = rule => selectors.some(key => Object.hasOwn(rule, key));

// 入力欄に明示された操作と判断が一意の場合だけ編集候補を作る。
export function proposePermissionFromDraft(text) {
  if (typeof text !== 'string' || !/変更|設定|にして|にする/u.test(text)) return null;
  const operations = AGENT_PERMISSION_OPERATIONS.filter(id => text.includes(id) || text.includes(labels[id]));
  const choices = [['allow', '許可'], ['confirm', '確認'], ['deny', '拒否']].filter(([, word]) => text.includes(word));
  return operations.length === 1 && choices.length === 1 && operations[0] !== 'permissions.change'
    ? { operation: operations[0], decision: choices[0][0] } : null;
}

export function applyPermissionPreset(layer, preset) {
  const retained = (layer?.rules ?? []).filter(rule => rule.locked || specific(rule));
  const locked = new Set(retained.filter(rule => rule.locked && !specific(rule)).map(rule => rule.operation));
  return { rules: [...structuredClone(retained), ...structuredClone(preset.rules.filter(rule =>
    !locked.has(rule.operation) && !retained.some(existing => JSON.stringify(existing) === JSON.stringify(rule))))] };
}

export function permissionChanges(before, after) {
  return AGENT_PERMISSION_OPERATIONS.flatMap(operation => {
    const previous = (before?.rules ?? []).filter(rule => rule.operation === operation);
    const next = (after?.rules ?? []).filter(rule => rule.operation === operation);
    return JSON.stringify(previous) === JSON.stringify(next) ? [] : [{ operation, before: previous, after: next }];
  });
}

export function createAgentPermissionUi({ document, api, translate = String, layer }) {
  const dialog = createUiDialog(document);
  dialog.id = 'agent-permission-dialog';
  dialog.classList.add('agent-permission-dialog');
  dialog.setAttribute('aria-labelledby', 'agent-permission-title');
  const initialTitle = document.createElement('h2');
  initialTitle.id = 'agent-permission-title';
  initialTitle.textContent = translate('エージェント権限');
  dialog.append(initialTitle);
  layer.append(dialog);
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = translate(text);
    if (className) node.className = className;
    return node;
  };
  const button = (text, action) => {
    const node = el('button', text, 'ui-button');
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  };
  const select = options => {
    const node = el('select', null, 'ui-select');
    for (const [value, label] of options) {
      const option = el('option', label);
      option.value = value;
      node.append(option);
    }
    return node;
  };
  const field = (label, control) => {
    const node = el('label', null, 'ui-field');
    node.append(el('span', label, 'ui-label'), control);
    return node;
  };
  let scope, view, draft, opener, generation = 0, dirty = false;
  const status = el('p');
  status.setAttribute('role', 'status');
  const fail = () => { status.textContent = translate('権限を読み込めないか、設定が変更されました。再読込してください。'); };
  const mark = () => { dirty = true; };
  let closedGeneration;
  const closing = () => { closedGeneration = ++generation; };
  const close = () => { closing(); dialog.close(); };
  dialog.addEventListener('cancel', closing);
  dialog.addEventListener('close', () => {
    if (closedGeneration === generation && !dialog.open) opener?.focus();
  });

  async function open(nextScope, trigger, proposal = null) {
    scope = structuredClone(nextScope);
    opener = trigger;
    const token = ++generation;
    try {
      const result = await api.get(scope);
      if (token !== generation) return;
      view = result;
      draft = structuredClone(view.layer);
      dirty = false;
      if (proposal && proposal.operation !== 'permissions.change') {
        draft ??= { rules: [] };
        draft.rules = draft.rules.filter(rule => rule.operation !== proposal.operation || specific(rule) || rule.locked);
        if (!draft.rules.some(rule => rule.operation === proposal.operation && rule.locked && !specific(rule))) {
          draft.rules.push(proposal);
          dirty = true;
        }
      }
      render();
      if (!dialog.open) dialog.showModal();
    } catch {
      if (!dialog.open) { renderError(); dialog.showModal(); } else fail();
    }
  }
  function renderError() {
    dialog.replaceChildren(el('h2', 'エージェント権限'), status, button('閉じる', close));
    dialog.firstChild.id = 'agent-permission-title';
    fail();
  }
  function render() {
    const title = el('h2', 'エージェント権限');
    title.id = 'agent-permission-title';
    const identity = el('p');
    identity.dataset.permissionScope = scope.level;
    identity.textContent = [translate(sources[scope.level]), scope.project, scope.session].filter(Boolean).join(' / ');
    const search = el('input', null, 'ui-input');
    search.type = 'search';
    const changed = el('input'); changed.type = 'checkbox';
    const preset = select([['', 'プリセットを選択'], ...Object.keys(view.presets).map(id => [id, presetLabels[id] ?? id])]);
    const rows = el('div', null, 'agent-permission-rows');
    const exceptions = el('textarea', null, 'ui-textarea');
    exceptions.rows = 4;
    let exceptionsValid = true;
    const preview = el('p');
    const targetDetails = el('details', null, 'ui-disclosure');
    const targetOperation = select(view.rows.map(row => [row.operation, labels[row.operation]]));
    const targetValue = el('textarea', null, 'ui-textarea');
    targetValue.value = '{"path":"src/example.js"}';
    const targetResult = el('p'); targetResult.setAttribute('role', 'status');
    targetDetails.append(el('summary', '対象別の実効権限'), field('操作', targetOperation), field('対象（JSON）', targetValue),
      button('実効権限を確認', async () => {
        try { targetResult.textContent = describe(await api.previewTarget(scope, draft, targetOperation.value, JSON.parse(targetValue.value))); }
        catch { targetResult.textContent = translate('設定値が無効です。'); }
      }), targetResult);
    const updateExceptions = () => {
      exceptions.value = JSON.stringify((draft?.rules ?? []).filter(specific), null, 2);
      exceptionsValid = true; exceptions.setCustomValidity('');
    };
    const renderRows = () => {
      rows.replaceChildren();
      for (const row of view.rows) {
        const rule = (draft?.rules ?? []).find(item => item.operation === row.operation && !specific(item));
        const original = (view.layer?.rules ?? []).find(item => item.operation === row.operation && !specific(item));
        if (search.value && ![row.operation, labels[row.operation]].some(value => value.toLowerCase().includes(search.value.toLowerCase()))) continue;
        if (changed.checked && JSON.stringify(rule) === JSON.stringify(original)) continue;
        const line = el('div', null, 'agent-permission-row');
        line.dataset.permissionOperation = row.operation;
        const choice = select(Object.entries(decisions).filter(([id]) => id !== 'inherit' || scope.level !== 'application'));
        choice.dataset.permissionDecision = row.operation;
        choice.value = rule?.decision ?? 'inherit';
        const lock = el('input'); lock.type = 'checkbox'; lock.checked = rule?.locked === true;
        choice.disabled = lock.disabled = row.operation === 'permissions.change';
        const set = () => {
          draft ??= { rules: [] };
          draft.rules = draft.rules.filter(item => item.operation !== row.operation || specific(item));
          if (choice.value !== 'inherit') draft.rules.push({ operation: row.operation, decision: choice.value, ...(lock.checked ? { locked: true } : {}) });
          else lock.checked = false;
          mark(); void refreshPreview();
        };
        choice.addEventListener('change', set); lock.addEventListener('change', set);
        const effective = el('span', null);
        effective.dataset.permissionEffective = row.operation;
        effective.textContent = describe(row);
        line.append(el('span', labels[row.operation]), field('設定値', choice), field('ロック', lock), effective);
        rows.append(line);
      }
    };
    const describe = row => translate('実効権限') + '：' + translate(decisions[row.decision]) + '（' + translate(sources[row.source] ?? row.source)
      + (row.locked ? '、' + translate('ロック') : '') + '）';
    let previewSequence = 0;
    async function refreshPreview() {
      const sequence = ++previewSequence;
      try {
        const result = await api.preview(scope, draft);
        if (sequence !== previewSequence) return;
        for (const node of rows.querySelectorAll('[data-permission-effective]')) {
          const row = result.find(item => item.operation === node.dataset.permissionEffective);
          if (row) node.textContent = describe(row);
        }
        preview.textContent = '';
      } catch { preview.textContent = translate('設定値が無効です。'); }
    }
    search.addEventListener('input', renderRows); changed.addEventListener('change', renderRows);
    preset.addEventListener('change', () => {
      if (!preset.value) return;
      draft = applyPermissionPreset(draft, view.presets[preset.value]);
      mark(); updateExceptions(); renderRows(); void refreshPreview();
    });
    exceptions.addEventListener('input', () => {
      try {
        const rules = JSON.parse(exceptions.value);
        if (!Array.isArray(rules) || rules.some(rule => !specific(rule))) throw new Error();
        draft = { rules: [...(draft?.rules ?? []).filter(rule => !specific(rule)), ...rules] };
        exceptionsValid = true; exceptions.setCustomValidity('');
        mark(); renderRows(); void refreshPreview();
      } catch {
        exceptionsValid = false; exceptions.setCustomValidity(translate('設定値が無効です。'));
        preview.textContent = translate('設定値が無効です。');
      }
    });
    const presetName = el('input', null, 'ui-input');
    const presetSave = button('独自プリセットを保存', () => {
      if (!presetName.value || !draft || !exceptionsValid) return;
      void confirmAction('独自プリセットを保存', presetName.value, async () => {
        await api.savePreset(presetName.value, draft, view.revision);
        await open(scope, opener);
      });
    });
    const reset = button('初期化', () => {
      draft = scope.level === 'application' ? structuredClone(view.presets.standard) : null;
      mark(); updateExceptions(); renderRows(); void refreshPreview();
    });
    const inherit = button('継承に戻す', () => {
      draft = null; mark(); updateExceptions(); renderRows(); void refreshPreview();
    });
    inherit.dataset.permissionAction = 'inherit';
    inherit.hidden = scope.level === 'application';
    const save = button('変更を確認', () => {
      if (!dirty || !exceptionsValid) { if (!exceptionsValid) exceptions.reportValidity(); return; }
      const before = view.layer ?? { rules: [] }, after = draft ?? { rules: [] };
      void confirmAction('権限変更を確定', JSON.stringify({ target: scope, changes: permissionChanges(before, after),
        inherit: draft === null }, null, 2), async () => {
        await api.save(scope, draft, view.revision);
        await open(scope, opener);
      });
    });
    save.dataset.permissionAction = 'review';
    const approval = button('承認と監査', () => void showApprovals());
    approval.dataset.permissionAction = 'approvals';
    const closeButton = button('閉じる', close);
    closeButton.dataset.permissionAction = 'close';
    dialog.replaceChildren(title, identity, field('検索', search), field('変更項目のみ', changed), field('プリセット', preset),
      rows, field('対象別例外（JSON）', exceptions), targetDetails, field('独自プリセット名', presetName), presetSave,
      preview, status, reset, inherit, save, approval, button('再読込', () => void open(scope, opener)), closeButton);
    updateExceptions(); renderRows(); void refreshPreview();
  }
  function confirmAction(title, details, action) {
    const confirm = createUiDialog(document);
    confirm.id = 'agent-permission-confirm-dialog';
    confirm.classList.add('confirmation-dialog');
    const heading = el('h2', title);
    heading.id = 'agent-permission-confirm-title';
    confirm.setAttribute('aria-labelledby', heading.id);
    const message = el('pre'); message.textContent = details;
    const error = el('p'); error.setAttribute('role', 'status');
    const cancel = button('キャンセル', () => confirm.close());
    cancel.autofocus = true;
    cancel.dataset.permissionAction = 'cancel';
    const accept = button('確定する', async () => {
      try { await action(); confirm.close(); } catch { error.textContent = translate('設定が変更されました。再読込してください。'); }
    });
    accept.dataset.permissionAction = 'accept';
    confirm.append(heading, message, error, cancel, accept);
    layer.append(confirm);
    confirm.addEventListener('close', () => confirm.remove(), { once: true });
    confirm.showModal(); cancel.focus();
  }
  async function showApprovals() {
    try {
      const result = await api.approvals(scope);
      const list = el('div');
      const panel = createUiDialog(document);
      panel.id = 'agent-approval-dialog';
      const title = el('h2', '承認と監査'); title.id = 'agent-approval-title';
      panel.setAttribute('aria-labelledby', title.id);
      for (const item of result.pending) {
        const entry = el('section');
        entry.append(el('p', translate(labels[item.operation]) + '（' + translate('設定による確認') + '）'),
          el('p', translate('プロジェクト') + '：' + item.project), el('p', translate('セッション') + '：' + item.session),
          el('p', translate('設定元') + '：' + translate(sources[item.source] ?? item.source)));
        const target = el('pre'); target.textContent = JSON.stringify(item.target, null, 2); entry.append(target);
        const grantScope = select([['once', '今回'], ['request', '依頼'], ['session', 'セッション'],
          ['project', 'プロジェクト'], ['application', '全体']]);
        const duration = select([['300000', '5分'], ['3600000', '1時間']]);
        entry.append(field('承認範囲', grantScope), field('期限', duration), button('承認内容を確認', () => {
          const options = { scope: grantScope.value, expiresAt: Date.now() + Number(duration.value) };
          confirmAction('承認を確定', JSON.stringify({ project: item.project, session: item.session, request: item.requestId,
            operation: item.operation, target: item.target, ...options }, null, 2), async () => {
            await api.approve(item.id, options); panel.close(); await showApprovals();
          });
        }), button('拒否', async () => { await api.dismiss(item.id); panel.close(); await showApprovals(); }));
        list.append(entry);
      }
      for (const item of result.grants) {
        const entry = el('section');
        entry.append(el('p', translate(labels[item.operation]) + '（' + translate(sources[item.scope] ?? item.scope) + '）'),
          el('p', translate('確認期限') + '：' + new Date(item.expiresAt).toLocaleString()),
          button('承認を取り消す', () => confirmAction('承認を取り消す', JSON.stringify(item.target), async () => {
            await api.revoke(item.id); panel.close(); await showApprovals();
          })));
        list.append(entry);
      }
      const history = el('details');
      history.append(el('summary', '監査履歴'));
      for (const item of [...result.history].reverse()) {
        history.append(el('p', new Date(item.at).toLocaleString() + '：' + (labels[item.operation] ?? item.operation)
          + '（' + [item.phase, sources[item.source] ?? item.source, item.scope].filter(Boolean).join('、') + '）'));
      }
      list.append(history);
      panel.append(title, list, button('閉じる', () => panel.close()));
      layer.append(panel); panel.addEventListener('close', () => panel.remove(), { once: true }); panel.showModal();
    } catch { fail(); }
  }
  return Object.freeze({ open, async openApprovals(nextScope, trigger) {
    await open(nextScope, trigger);
    if (dialog.open) await showApprovals();
  }, dispose: () => dialog.remove() });
}
