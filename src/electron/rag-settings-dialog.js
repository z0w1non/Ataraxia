import { createUiControlElement } from './ui-control-catalog.js';

const fields = [
  ['reference_max_file_bytes', '資料ごとの最大バイト数', 1024, 4194304, 1],
  ['reference_max_total_bytes', '資料全体の最大バイト数', 1024, 16777216, 1],
  ['reference_max_files', '最大資料数', 1, 2048, 1],
  ['reference_max_results', 'RAGの最大検索結果数', 1, 32, 1],
  ['reference_max_context_bytes', '最大コンテキストバイト数', 1, 262144, 1],
  ['reference_chunk_characters', '抜粋の最大文字数', 128, 8192, 1],
  ['reference_max_embedding_chunks', '意味検索の最大抜粋数', 1, 4096, 1],
  ['reference_min_similarity', '意味検索の最小類似度', 0, 1, 'any'],
];

export async function openRagSettingsDialog({ projectName, sessionId, focusTarget, dialogLayer, translate, notify }) {
  const dialog = createUiControlElement(document, 'dialog');
  dialog.classList.add('project-agent-profile-dialog', 'rag-settings-dialog');
  const title = document.createElement('h2');
  title.id = `rag-settings-${window.crypto.randomUUID()}`;
  title.textContent = translate('RAG設定');
  dialog.setAttribute('aria-labelledby', title.id);
  const description = document.createElement('p');
  description.textContent = translate('未指定の項目は上位の設定を継承します。明示的に添付した資料は常に利用できます。');
  const form = document.createElement('div');
  form.className = 'rag-settings-fields';
  const enabledLabel = createUiControlElement(document, 'label');
  enabledLabel.textContent = translate('自動検索');
  const enabled = createUiControlElement(document, 'select');
  for (const [value, label] of [['', '上位設定を継承'], ['true', '有効'], ['false', '無効']]) {
    const option = document.createElement('option');
    option.value = value; option.textContent = translate(label); enabled.append(option);
  }
  enabledLabel.append(enabled); form.append(enabledLabel);
  const semanticLabel = createUiControlElement(document, 'label');
  semanticLabel.textContent = translate('意味検索を必須にする');
  const semantic = createUiControlElement(document, 'select');
  semantic.dataset.ragSetting = 'reference_semantic_required';
  semantic.setAttribute('aria-label', translate('意味検索を必須にする'));
  for (const [value, label] of [['', '上位設定を継承'], ['true', '有効'], ['false', '無効']]) {
    const option = document.createElement('option');
    option.value = value; option.textContent = translate(label); semantic.append(option);
  }
  semanticLabel.append(semantic); form.append(semanticLabel);
  const inputs = new Map();
  for (const [key, label, min, max, step] of fields) {
    const wrapper = createUiControlElement(document, 'label');
    wrapper.textContent = translate(label);
    const input = createUiControlElement(document, 'input');
    input.type = 'number'; input.min = String(min); input.max = String(max); input.step = String(step);
    input.dataset.ragSetting = key;
    wrapper.append(input); form.append(wrapper); inputs.set(key, input);
  }
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  let indexTimer;
  if (sessionId !== undefined) {
    const identity = { projectName, sessionId };
    const workspaceStatus = document.createElement('p');
    workspaceStatus.setAttribute('role', 'status');
    workspaceStatus.dataset.workspaceIndexStatus = '';
    const rebuild = createUiControlElement(document, 'button');
    rebuild.type = 'button'; rebuild.textContent = translate('資料索引を再構築');
    rebuild.dataset.workspaceIndexRebuild = '';
    const stop = createUiControlElement(document, 'button');
    stop.type = 'button'; stop.textContent = translate('再構築を中止'); stop.disabled = true;
    const query = createUiControlElement(document, 'input');
    query.type = 'search'; query.maxLength = 4096;
    query.dataset.workspaceIndexQuery = '';
    query.placeholder = translate('資料の検索語を入力'); query.setAttribute('aria-label', translate('資料の検索語を入力'));
    const search = createUiControlElement(document, 'button');
    search.type = 'button'; search.textContent = translate('検索根拠を確認');
    search.dataset.workspaceIndexSearch = '';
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
        results.replaceChildren();
        for (const item of items) {
          const row = document.createElement('li');
          row.textContent = `${item.path}:${item.line_start}–${item.line_end} · ${item.source_sha256}\n${item.content}`;
          results.append(row);
        }
        if (!items.length) {
          const row = document.createElement('li'); row.textContent = translate('一致する資料はありません。'); results.append(row);
        }
      } catch { if (dialog.isConnected) workspaceStatus.textContent = translate('資料の検索根拠を確認できませんでした。'); }
      finally { if (dialog.isConnected) search.disabled = false; }
    });
    form.append(workspaceStatus, rebuild, stop, query, search, results);
    dialog.addEventListener('close', () => {
      if (rebuilding) void window.ataraxia.ragSettings.workspaceIndex.cancel(identity).catch(() => {});
    }, { once: true });
    queueMicrotask(() => void refreshWorkspace());
    const indexStatus = document.createElement('p');
    indexStatus.setAttribute('role', 'status');
    indexStatus.dataset.conversationIndexStatus = '';
    const retry = createUiControlElement(document, 'button');
    retry.type = 'button'; retry.textContent = translate('会話索引を再計算');
    retry.dataset.conversationIndexRetry = '';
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
    form.append(indexStatus, retry);
    queueMicrotask(() => void refresh());
  }
  const actions = document.createElement('div');
  actions.className = 'project-agent-profile-actions';
  const save = createUiControlElement(document, 'button');
  save.type = 'button'; save.textContent = translate('保存'); save.disabled = true;
  const reset = createUiControlElement(document, 'button');
  reset.type = 'button'; reset.textContent = translate('すべて継承'); reset.disabled = true;
  const cancel = createUiControlElement(document, 'button');
  cancel.type = 'button'; cancel.textContent = translate('キャンセル');
  actions.append(save, reset, cancel);
  dialog.append(title, description, form, status, actions);
  dialogLayer.append(dialog);
  cancel.addEventListener('click', () => dialog.close('cancelled'));
  dialog.addEventListener('close', () => {
    clearTimeout(indexTimer); dialog.remove(); if (focusTarget?.isConnected) focusTarget.focus();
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
