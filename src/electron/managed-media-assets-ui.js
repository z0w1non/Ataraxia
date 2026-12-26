// 画面は取得先を指定できない。進捗は Main が検証した固定資産だけを表示する。
export function connectManagedMediaAssets({ document, api, format }) {
  const check = document.querySelector('#managed-media-check');
  const install = document.querySelector('#managed-media-install');
  const cancel = document.querySelector('#managed-media-cancel');
  const status = document.querySelector('#managed-media-status');
  if (![check, install, cancel, status].every(Boolean)
      || !['status', 'install', 'cancel', 'onProgress'].every(key => typeof api?.[key] === 'function')
      || typeof format !== 'function') throw new TypeError('Managed media controls are required.');
  let busy = false, disposed = false, resumeId;
  const controls = (working, cancellable = false) => {
    busy = working;
    check.disabled = install.disabled = working;
    cancel.disabled = !cancellable;
    install.textContent = format(resumeId ? 'gui_managed_media_resume' : 'gui_managed_media_install');
  };
  const show = (key, ...args) => { if (!disposed) status.textContent = format(key, ...args); };
  const onCheck = async () => {
    if (busy) return;
    controls(true); show('gui_managed_media_checking');
    try {
      const result = await api.status();
      if (result.busy) show('gui_managed_media_busy');
      else if (result.installed) show('gui_managed_media_installed', result.version);
      else show('gui_managed_media_missing', result.availableVersion);
    } catch { show('gui_managed_media_failed'); }
    finally { if (!disposed) controls(false); }
  };
  const onInstall = async () => {
    if (busy) return;
    controls(true, true); show('gui_managed_media_checking');
    try {
      const result = await api.install(resumeId);
      resumeId = result.resumeId;
      if (result.ok) show('gui_managed_media_installed', result.version);
      else if (result.code === 'CANCELLED') show('gui_managed_media_cancelled');
      else if (result.code === 'ASSET_APPROVAL_REQUIRED') show('gui_managed_media_declined');
      else show('gui_managed_media_failed');
    } catch { show('gui_managed_media_failed'); }
    finally { if (!disposed) controls(false); }
  };
  const onCancel = () => { if (busy) { cancel.disabled = true; void api.cancel().catch(() => {}); } };
  const unsubscribe = api.onProgress(progress => {
    if (!busy || disposed) return;
    if (progress.phase === 'acquisition' && Number.isSafeInteger(progress.bytes) && progress.total > 0) {
      show('gui_managed_media_progress', Math.min(100, Math.floor(progress.bytes * 100 / progress.total)));
    } else if (progress.phase === 'verification') show('gui_managed_media_verifying');
    else if (progress.phase === 'extraction') show('gui_managed_media_extracting');
  });
  check.addEventListener('click', onCheck);
  install.addEventListener('click', onInstall);
  cancel.addEventListener('click', onCancel);
  return { dispose() {
    disposed = true;
    if (busy) void api.cancel().catch(() => {});
    unsubscribe();
    check.removeEventListener('click', onCheck);
    install.removeEventListener('click', onInstall);
    cancel.removeEventListener('click', onCancel);
  } };
}
