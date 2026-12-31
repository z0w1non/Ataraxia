import { updateProgressDisplay } from './progress-display.js';

// 画面は取得先を指定できない。進捗は Main が検証した固定資産だけを表示する。
export function connectManagedMediaAssets({ document, api, format }) {
  const check = document.querySelector('#managed-media-check');
  const install = document.querySelector('#managed-media-install');
  const cancel = document.querySelector('#managed-media-cancel');
  const repair = document.querySelector('#managed-media-repair');
  const status = document.querySelector('#managed-media-status');
  const meter = document.querySelector('#managed-media-progress'), percent = document.querySelector('#managed-media-percent');
  const asset = document.querySelector('#managed-media-asset');
  const backendStatus = document.querySelector('#comfy-backend-status');
  const backendStart = document.querySelector('#comfy-backend-start');
  const backendStop = document.querySelector('#comfy-backend-stop');
  const backendRestart = document.querySelector('#comfy-backend-restart');
  const backendButtons = { status: backendStatus, start: backendStart, stop: backendStop, restart: backendRestart };
  if (![check, install, cancel, repair, status, asset, ...Object.values(backendButtons)].every(Boolean)
      || !['status', 'install', 'repair', 'cancel', 'onProgress', 'backendStatus', 'backendAction'].every(key => typeof api?.[key] === 'function')
      || typeof format !== 'function') throw new TypeError('Managed media controls are required.');
  let busy = false, installing = false, disposed = false, resumeId;
  const controls = (working, cancellable = false) => {
    busy = working;
    check.disabled = install.disabled = repair.disabled = asset.disabled = working;
    cancel.disabled = !cancellable;
    for (const button of Object.values(backendButtons)) button.disabled = working;
    install.textContent = format(resumeId ? 'gui_managed_media_resume' : 'gui_managed_media_install');
  };
  const show = (key, ...args) => { if (!disposed) status.textContent = format(key, ...args); };
  const onCheck = async () => {
    if (busy) return;
    controls(true); show('gui_managed_media_checking');
    try {
      const result = await api.status(asset.value);
      resumeId = typeof result.resumeId === 'string' ? result.resumeId : undefined;
      if (result.busy) show('gui_managed_media_busy');
      else if (result.installed) show('gui_managed_media_installed', result.version);
      else show('gui_managed_media_missing', result.availableVersion);
    } catch { show('gui_managed_media_failed'); }
    finally { if (!disposed) controls(false); }
  };
  const installSelected = async repairing => {
    if (busy) return;
    installing = true;
    controls(true, true); show('gui_managed_media_checking');
    try {
      const result = repairing ? await api.repair(asset.value) : await api.install(resumeId, asset.value);
      resumeId = result.resumeId;
      if (result.ok) show('gui_managed_media_installed', result.version);
      else if (result.code === 'CANCELLED') show('gui_managed_media_cancelled');
      else if (result.code === 'ASSET_APPROVAL_REQUIRED') show('gui_managed_media_declined');
      else if (result.code === 'ASSET_HTTP_UNAVAILABLE') show('gui_managed_media_http_unavailable');
      else if (result.code === 'ASSET_RANGE_UNAVAILABLE') show('gui_managed_media_range_unavailable');
      else show('gui_managed_media_failed');
    } catch { show('gui_managed_media_failed'); }
    finally { installing = false; updateProgressDisplay(meter, percent, null, null); if (!disposed) controls(false); }
  };
  const onInstall = () => installSelected(false);
  const onRepair = () => installSelected(true);
  const onBackend = action => async () => {
    if (busy) return;
    controls(true);
    try {
      const result = action === 'status' ? await api.backendStatus() : await api.backendAction(action);
      if (result.cancelled) show('gui_managed_media_cancelled');
      else show('gui_comfy_state_' + (result.status ?? result).state);
    } catch { show('gui_managed_media_failed'); }
    finally { if (!disposed) controls(false); }
  };
  const onBackendStatus = onBackend('status'), onBackendStart = onBackend('start');
  const onBackendStop = onBackend('stop'), onBackendRestart = onBackend('restart');
  backendStatus.addEventListener('click', onBackendStatus);
  backendStart.addEventListener('click', onBackendStart);
  backendStop.addEventListener('click', onBackendStop);
  backendRestart.addEventListener('click', onBackendRestart);
  const onCancel = () => { if (installing) { cancel.disabled = true; void api.cancel().catch(() => {}); } };
  const onAssetChange = () => { resumeId = undefined; status.textContent = ''; controls(false); };
  const unsubscribe = api.onProgress(progress => {
    if (!busy || disposed) return;
    updateProgressDisplay(meter, percent, progress.phase === 'acquisition' ? progress.bytes : null, progress.total);
    if (progress.phase === 'acquisition' && Number.isSafeInteger(progress.bytes) && progress.total > 0) {
      show('gui_managed_media_acquiring');
    } else if (progress.phase === 'verification') show('gui_managed_media_verifying');
    else if (progress.phase === 'extraction') show('gui_managed_media_extracting');
  });
  check.addEventListener('click', onCheck);
  install.addEventListener('click', onInstall);
  repair.addEventListener('click', onRepair);
  cancel.addEventListener('click', onCancel);
  asset.addEventListener('change', onAssetChange);
  return { dispose() {
    disposed = true;
    if (installing) void api.cancel().catch(() => {});
    backendStatus.removeEventListener('click', onBackendStatus);
    backendStart.removeEventListener('click', onBackendStart);
    backendStop.removeEventListener('click', onBackendStop);
    backendRestart.removeEventListener('click', onBackendRestart);
    unsubscribe();
    check.removeEventListener('click', onCheck);
    install.removeEventListener('click', onInstall);
    repair.removeEventListener('click', onRepair);
    cancel.removeEventListener('click', onCancel);
    asset.removeEventListener('change', onAssetChange);
  } };
}
