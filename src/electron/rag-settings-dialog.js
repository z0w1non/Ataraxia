import { createUiDialog } from './ui-control-catalog.js';

export async function openRagSettingsDialog({ projectName, sessionId, focusTarget, dialogLayer, translate, notify, reactRuntime }) {
  const dialog = createUiDialog(document);
  dialog.classList.add('project-agent-profile-dialog', 'rag-settings-dialog');
  const title = document.createElement('h2');
  title.id = `rag-settings-${window.crypto.randomUUID()}`;
  title.textContent = translate('RAG設定');
  dialog.setAttribute('aria-labelledby', title.id);
  const description = document.createElement('p');
  description.textContent = translate('未指定の項目は上位の設定を継承します。明示的に添付した資料は常に利用できます。');
  const form = document.createElement('div');
  form.className = 'rag-settings-fields';
  const fieldsHost = document.createElement('div');
  fieldsHost.className = 'rag-settings-field-host';
  form.append(fieldsHost);
  const fieldsRoot = reactRuntime.createRoot(fieldsHost);
  reactRuntime.flushSync(() => fieldsRoot.render(reactRuntime.createElement(reactRuntime.RagSettingsFields, { translate })));
  const controlRoots = [];
  const mountControls = (host, kind) => {
    const root = reactRuntime.createRoot(host);
    controlRoots.push(root);
    reactRuntime.flushSync(() => root.render(reactRuntime.createElement(reactRuntime.RagDialogControls, { kind, translate })));
    return host;
  };
  const enabled = fieldsHost.querySelector('[data-rag-enabled]');
  const semantic = fieldsHost.querySelector('[data-rag-setting="reference_semantic_required"]');
  const inputs = new Map(reactRuntime.ragFields.map(([key]) => [key, fieldsHost.querySelector('[data-rag-setting="' + key + '"]')]));
  let resultsRoot;
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  let indexTimer;
  if (sessionId !== undefined) {
    const identity = { projectName, sessionId };
    const workspaceStatus = document.createElement('p');
    workspaceStatus.setAttribute('role', 'status');
    workspaceStatus.dataset.workspaceIndexStatus = '';
    const controls = document.createElement('div');
    controls.className = 'rag-settings-field-host';
    mountControls(controls, 'workspace');
    const rebuild = controls.querySelector('[data-workspace-index-rebuild]');
    const stop = controls.querySelector('[data-workspace-index-stop]');
    const query = controls.querySelector('[data-workspace-index-query]');
    const search = controls.querySelector('[data-workspace-index-search]');
    const results = document.createElement('ul');
    results.dataset.workspaceIndexResults = '';
    results.setAttribute('aria-label', translate('検索根拠'));
    let rebuilding = false;
    let cancelRequested = false;
    const showWorkspaceStatus = (result) => {
      const labels = { missing: '資料索引は未作成です。', stale: '資料索引は更新が必要です。',
        ready: '資料索引は準備できています。', disabled: '資料の自動検索は無効です。', building: '資料索引を再構築中です。' };
      workspaceStatus.textContent = translate(labels[result?.state] ?? '資料索引の状態を確認できません。');
      rebuild.disabled = ['disabled', 'building'].includes(result?.state);
      search.disabled = result?.state === 'disabled';
    };
    const refreshWorkspace = async () => {
      try { const result = await window.ataraxia.ragSettings.workspaceIndex.status(identity);
        if (dialog.isConnected && !rebuilding) showWorkspaceStatus(result);
      } catch { if (dialog.isConnected) workspaceStatus.textContent = translate('資料索引の状態を確認できません。'); }
    };
    rebuild.addEventListener('click', async () => {
      rebuilding = true; cancelRequested = false; stop.disabled = false; showWorkspaceStatus({ state: 'building' });
      let failed = false;
      try {
        const result = await window.ataraxia.ragSettings.workspaceIndex.rebuild(identity);
        if (dialog.isConnected) showWorkspaceStatus(result);
      } catch {
        failed = true;
        if (dialog.isConnected) workspaceStatus.textContent = translate(cancelRequested
          ? '資料索引の再構築を停止しました。' : '資料索引の再構築を完了できませんでした。');
      } finally {
        rebuilding = false; stop.disabled = true;
        if (dialog.isConnected) { rebuild.disabled = false; if (!failed) void refreshWorkspace(); }
      }
    });
    stop.addEventListener('click', () => {
      cancelRequested = true; stop.disabled = true;
      void window.ataraxia.ragSettings.workspaceIndex.cancel(identity).catch(() => { cancelRequested = false; });
    });
    search.addEventListener('click', async () => {
      if (!query.value.trim()) { query.focus(); return; }
      search.disabled = true;
      try {
        const items = await window.ataraxia.ragSettings.workspaceIndex.search({ ...identity, query: query.value });
        if (!dialog.isConnected) return;
        if (!resultsRoot) resultsRoot = reactRuntime.createRoot(results);
        reactRuntime.flushSync(() => resultsRoot.render(reactRuntime.createElement(reactRuntime.RagSearchResults, {
          items, emptyText: translate('一致する資料はありません。'),
        })));
      } catch { if (dialog.isConnected) workspaceStatus.textContent = translate('資料の検索根拠を確認できませんでした。'); }
      finally { if (dialog.isConnected) search.disabled = false; }
    });
    form.append(workspaceStatus, controls, results);
    dialog.addEventListener('close', () => {
      if (rebuilding) void window.ataraxia.ragSettings.workspaceIndex.cancel(identity).catch(() => {});
    }, { once: true });
    queueMicrotask(() => void refreshWorkspace());
    const indexStatus = document.createElement('p');
    indexStatus.setAttribute('role', 'status');
    indexStatus.dataset.conversationIndexStatus = '';
    const indexControls = document.createElement('div');
    indexControls.className = 'rag-settings-field-host';
    mountControls(indexControls, 'index');
    const retry = indexControls.querySelector('[data-conversation-index-retry]');
    const labels = { queued: '会話索引は待機中です。', running: '会話索引を計算中です。',
      complete: '会話索引は準備できています。', failed: '会話索引の計算に失敗しました。',
      disabled: '会話の自動検索は無効です。', cancelled: '会話索引の計算は停止しました。' };
    const refresh = async (recalculate = false) => {
      try {
        const result = await window.ataraxia.ragSettings.getIndexStatus(projectName, sessionId, recalculate);
        if (!dialog.isConnected) return;
        indexStatus.textContent = translate(labels[result?.state] ?? '会話索引の状態を確認できません。');
        retry.disabled = ['queued', 'running', 'disabled'].includes(result?.state);
        if (['queued', 'running'].includes(result?.state)) indexTimer = setTimeout(() => void refresh(), 1000);
      } catch {
        if (dialog.isConnected) { indexStatus.textContent = translate('会話索引の状態を確認できません。'); retry.disabled = false; }
      }
    };
    retry.addEventListener('click', () => { clearTimeout(indexTimer); retry.disabled = true; void refresh(true); });
    form.append(indexStatus, indexControls);
    queueMicrotask(() => void refresh());
  }
  const actions = document.createElement('div');
  actions.className = 'project-agent-profile-actions';
  mountControls(actions, 'dialog');
  const save = actions.querySelector('[data-rag-save]');
  const reset = actions.querySelector('[data-rag-reset]');
  const cancel = actions.querySelector('[data-rag-cancel]');
  dialog.append(title, description, form, status, actions);
  dialogLayer.append(dialog);
  cancel.addEventListener('click', () => dialog.close('cancelled'));
  dialog.addEventListener('close', () => {
    clearTimeout(indexTimer); resultsRoot?.unmount(); fieldsRoot.unmount();
    for (const root of controlRoots) root.unmount();
    dialog.remove(); if (focusTarget?.isConnected) focusTarget.focus();
  }, { once: true });
  dialog.showModal();
  try {
    const state = await window.ataraxia.ragSettings.get(projectName, sessionId);
    if (!dialog.isConnected) return;
    const override = (sessionId === undefined ? state.project : state.session) ?? {};
    enabled.value = Object.hasOwn(override, 'reference_enabled') ? String(override.reference_enabled) : '';
    semantic.value = Object.hasOwn(override, 'reference_semantic_required') ? String(override.reference_semantic_required) : '';
    semantic.setAttribute('title', translate('有効時は意味検索を利用できない資料を自動検索結果に含めません。'));
    for (const [key, input] of inputs) {
      input.value = Object.hasOwn(override, key) ? String(override[key]) : '';
      input.placeholder = String(state.inherited[key] ?? '');
    }
    enabled.setAttribute('aria-label', translate('自動検索'));
    save.disabled = false; reset.disabled = false;
    const persist = async (value) => {
      save.disabled = true; reset.disabled = true;
      try {
        if (sessionId === undefined) await window.ataraxia.ragSettings.setProject(projectName, value);
        else await window.ataraxia.ragSettings.setSession(projectName, sessionId, value);
        dialog.close('saved'); notify?.(translate('RAG設定を保存しました。'));
      } catch {
        status.textContent = translate('RAG設定を保存できませんでした。値と上限を確認してください。');
      } finally { save.disabled = false; reset.disabled = false; }
    };
    save.addEventListener('click', () => {
      const value = {};
      if (enabled.value !== '') value.reference_enabled = enabled.value === 'true';
      if (semantic.value !== '') value.reference_semantic_required = semantic.value === 'true';
      for (const [key, input] of inputs) {
        if (!input.reportValidity()) return;
        if (input.value !== '') value[key] = Number(input.value);
      }
      void persist(Object.keys(value).length ? value : null);
    });
    reset.addEventListener('click', () => { void persist(null); });
  } catch {
    status.textContent = translate('RAG設定を読み込めませんでした。');
  }
}
