// 関連する設定を一度に保存する単位。単独で反映できる選択とチェックは即時保存する。
export function settingsDraftGroup(path, type) {
  if (path.startsWith('workflow_budget.')) return 'workflow-budget';
  if (path.startsWith('context_compression.')) return 'context-compression';
  if (['gui.stream_interval_ms', 'gui.stream_fade_ms'].includes(path)) return 'stream-timing';
  if (['resources_root', 'resources_user'].includes(path)) return 'resources';
  if (['koboldcpp.paths.install_directory', 'koboldcpp.paths.executable', 'koboldcpp.startup_parameters'].includes(path)) return 'kobold-runtime';
  if (['llama_cpp.executable', 'llama_cpp.startup_parameters'].includes(path)) return 'llama-runtime';
  if (['koboldcpp.release_tag', 'koboldcpp.sha256'].includes(path)) return 'kobold-release';
  if (['project_name', 'model_storage_directory', 'media_model_directories', 'media_model_search_directories',
    'llama_cpp.build', 'interface_language'].includes(path)) return path;
  if (['text', 'number', 'textarea'].includes(type)) return path;
  return null;
}

export function createSettingsDraftGroups({ document, controls, read, current, save, translate }) {
  const groups = new Map();
  const paths = new Set();
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const valueOf = path => path.split('.').reduce((value, key) => value?.[key], current());
  for (const control of controls) {
    const path = control.dataset.configPath;
    const id = settingsDraftGroup(path, control.type);
    if (!id) continue;
    paths.add(path);
    control.dataset.settingsDraftGroup = id;
    if (!groups.has(id)) groups.set(id, { id, controls: [] });
    groups.get(id).controls.push(control);
  }
  function dirty(group) {
    return group.controls.some(control => {
      try { return !equal(read(control), valueOf(control.dataset.configPath)); }
      catch { return true; }
    });
  }
  function refresh() {
    for (const group of groups.values()) {
      const changed = dirty(group);
      group.button.disabled = group.busy || !changed;
      group.cancel.disabled = group.busy || !changed;
      if (!group.busy) group.status.textContent = changed ? translate('未保存の変更') : '';
    }
  }
  async function persist(group) {
    if (group.busy) return false;
    if (!dirty(group)) return true;
    for (const control of group.controls) {
      if (!control.reportValidity()) {
        group.status.textContent = translate('入力内容を確認してください。');
        return false;
      }
    }
    let changes;
    try { changes = group.controls.map(control => ({ path: control.dataset.configPath, value: read(control) }))
      .filter(change => !equal(change.value, valueOf(change.path))); }
    catch { group.status.textContent = translate('入力内容を確認してください。'); return false; }
    group.busy = true;
    group.row.dataset.busy = 'true';
    group.status.textContent = translate('保存中');
    refresh();
    try {
      await save(changes);
      group.status.textContent = translate(group.id === 'kobold-runtime' || group.id === 'kobold-release' || group.id === 'interface_language'
        ? '保存済み（再起動後に反映）' : '保存しました。');
      return true;
    } catch {
      group.status.textContent = translate('設定を保存できませんでした。入力内容を確認してください。');
      return false;
    } finally {
      group.busy = false;
      delete group.row.dataset.busy;
      const message = group.status.textContent;
      refresh();
      group.status.textContent = message;
    }
  }
  for (const group of groups.values()) {
    const last = group.controls.at(-1);
    const anchor = group.id.endsWith('-runtime') ? last.closest('fieldset') : null;
    const field = last.closest('.ui-field, label.ui-label') ?? last;
    const row = document.createElement('div');
    row.className = 'settings-action-row settings-draft-actions';
    row.dataset.settingsDraftGroup = group.id;
    const existingSave = group.id === 'kobold-runtime' ? document.querySelector('#startup-parameter-save')
      : group.id === 'llama-runtime' ? document.querySelector('#llama-startup-parameter-save') : null;
    const button = existingSave ?? document.createElement('button');
    button.type = 'button'; button.className = 'ui-button'; button.dataset.icon = 'save';
    const names = { 'workflow-budget': '依頼全体の予算', 'context-compression': 'コンテキスト圧縮',
      'stream-timing': '表示タイミング', resources: 'リソース設定', 'kobold-runtime': '実行設定',
      'llama-runtime': '実行設定', 'kobold-release': '導入情報' };
    const fieldLabel = group.controls[0].labels?.[0]?.textContent?.trim();
    group.label = names[group.id] ? translate(names[group.id]) : fieldLabel || translate('設定');
    button.textContent = names[group.id] ? translate(names[group.id] + 'を保存') : translate('変更を保存');
    const cancel = document.createElement('button');
    cancel.type = 'button'; cancel.className = 'ui-button'; cancel.dataset.icon = 'document-restore';
    cancel.textContent = translate('変更を元に戻す');
    const status = document.createElement('span');
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    row.append(button, cancel, status);
    if (anchor) anchor.append(row); else field.after(row);
    Object.assign(group, { button, cancel, status, row });
    button.addEventListener('click', () => { void persist(group); });
    cancel.addEventListener('click', () => {
      for (const control of group.controls) control.dispatchEvent(new CustomEvent('settings-draft-restore', { bubbles: true }));
      refresh();
    });
  }
  document.addEventListener('input', refresh);
  document.addEventListener('change', refresh);
  document.addEventListener('settings-draft-input', refresh);
  refresh();
  return Object.freeze({ has: path => paths.has(path), refresh,
    dirty: () => [...groups.values()].filter(dirty),
    save: group => persist(group),
    discard(group) {
      for (const control of group.controls) control.dispatchEvent(new CustomEvent('settings-draft-restore', { bubbles: true }));
      refresh();
    },
  });
}
