// 案内は既存の設定・プロジェクト・依頼操作へ移動し、依頼や設定を自動変更しない。
export function connectFirstUseGuide({ document, message, openModel, openProject, focusRequest, testConnection }) {
  const element = (name) => document.querySelector('#first-use-guide-' + name);
  const panel = element('panel');
  const open = document.querySelector('#first-use-guide-open');
  const close = document.querySelector('#first-use-guide-close');
  const model = document.querySelector('#first-use-guide-model');
  const check = document.querySelector('#first-use-guide-check');
  const project = document.querySelector('#first-use-guide-project');
  const request = document.querySelector('#first-use-guide-request');
  const status = element('status');
  let initialized = false, visible = false, projectCount = 0, hasSession = false, revision = 0;
  function render() {
    panel.hidden = !visible;
    panel.dataset.projectReady = String(projectCount > 0);
    panel.dataset.sessionReady = String(hasSession);
    request.disabled = !hasSession;
    const projectStatus = element('project-status');
    const requestStatus = element('request-status');
    if (projectStatus) projectStatus.textContent = message(projectCount > 0 ? 'gui_first_use_project_ready' : 'gui_first_use_project_missing');
    if (requestStatus) requestStatus.textContent = message(hasSession ? 'gui_first_use_request_ready' : 'gui_first_use_request_missing');
  }
  function connection(state, key) {
    status.dataset.connection = state;
    status.textContent = message(key);
  }
  connection('unknown', 'gui_first_use_unknown');
  open.addEventListener('click', () => {
    visible = true; render();
    document.querySelector('#first-use-guide-title')?.focus?.();
  });
  close.addEventListener('click', () => {
    visible = false;
    revision++;
    connection('unknown', 'gui_first_use_unknown');
    render();
    open.focus?.();
  });
  model.addEventListener('click', openModel);
  project.addEventListener('click', () => openProject(projectCount > 0));
  request.addEventListener('click', () => { if (hasSession) focusRequest(); });
  check.addEventListener('click', async () => {
    if (check.disabled) return;
    const current = ++revision;
    check.disabled = true;
    connection('checking', 'gui_first_use_checking');
    try {
      const connected = await testConnection();
      if (current === revision) connection(connected === true ? 'connected' : 'failed',
        connected === true ? 'gui_first_use_connected' : 'gui_first_use_failed');
    } catch {
      if (current === revision) connection('failed', 'gui_first_use_failed');
    } finally { check.disabled = false; }
  });
  render();
  return { invalidateConnection() {
    revision++;
    connection('unknown', 'gui_first_use_unknown');
  }, update(state) {
    if (!Number.isSafeInteger(state?.projectCount) || state.projectCount < 0 || typeof state.hasSession !== 'boolean') {
      throw new TypeError('初回案内の状態が不正です。');
    }
    projectCount = state.projectCount;
    hasSession = state.hasSession;
    if (!initialized) { initialized = true; visible = projectCount === 0; }
    render();
  } };
}
