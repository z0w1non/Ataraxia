import { mediaModelAssets, resolveMediaModelAsset } from '../domain/media-backend-assets.js';
import { updateProgressDisplay } from './progress-display.js';

// 画面は固定カタログの ID だけを渡し、取得先と検証は Main に任せる。
export function connectMediaModelAcquisition({ document, api, format, onInstalled = () => {}, createToken = () => crypto.randomUUID() }) {
  const find = id => document.querySelector('#media-model-acquisition-' + id);
  const [select, preview, details, install, cancel, status, register] = ['select', 'preview', 'details', 'install', 'cancel', 'status', 'register'].map(find);
  const meter = find('progress'), percent = find('percent');
  if (![select, preview, details, install, cancel, status, register].every(Boolean)
      || !['status', 'install', 'cancel', 'onProgress', 'registerModel'].every(key => typeof api?.[key] === 'function')
      || typeof format !== 'function') throw new TypeError('Media model acquisition controls are required.');
  function populate(category) {
    const kinds = ({ 'image-models': ['image'], 'video-models': ['video'], 'audio-models': ['transcription'],
      'shared-models': ['encoder', 'embedding'] })[category];
    select.replaceChildren(...mediaModelAssets.filter(model => !kinds || kinds.includes(model.kind)).map(model => {
    const option = document.createElement('option');
    option.value = model.id;
    option.textContent = model.label + ' / ' + format('gui_media_model_kind_' + model.kind);
    return option;
    }));
  }
  populate();
  let busy = false, disposed = false, token, resumeId, prepared = false, installed = false, category, shownCategory;
  const selectedKind = () => mediaModelAssets.find(model => model.id === select.value)?.kind;
  const show = (key, ...args) => { if (!disposed) status.textContent = format(key, ...args); };
  function controls() {
    select.disabled = preview.disabled = busy;
    install.disabled = busy || !prepared;
    cancel.disabled = !token;
    register.disabled = busy || !installed || !['transcription', 'embedding'].includes(selectedKind());
  }
  function reset() {
    prepared = installed = false; resumeId = undefined;
    details.textContent = status.textContent = '';
    controls();
  }
  function applyCategory() {
    if (!busy && category !== shownCategory) { shownCategory = category; populate(category); reset(); }
  }
  const onCategory = event => { category = event.detail; applyCategory(); };
  document.addEventListener('media-model-category', onCategory);
  async function inspect() {
    if (busy) return;
    reset(); busy = true; controls(); show('gui_managed_media_checking');
    try {
      const asset = resolveMediaModelAsset(select.value);
      const result = await api.status(asset.id);
      if (disposed) return;
      if (result.busy) { show('gui_managed_media_busy'); return; }
      details.textContent = [format('gui_media_model_version') + ': ' + asset.version,
        format('gui_media_model_size') + ': ' + asset.bytes + ' bytes', 'SHA-256: ' + asset.sha256,
        asset.license, asset.licenseUrl, asset.releaseUrl].join('\n');
      resumeId = result.resumeId ?? undefined;
      installed = result.installed; prepared = !installed;
      show(result.installed ? 'gui_managed_media_installed' : 'gui_managed_media_missing', result.version ?? asset.version);
    } catch { show('gui_managed_media_failed'); }
    finally { busy = false; if (!disposed) { applyCategory(); controls(); } }
  }
  async function acquire() {
    if (busy || !prepared) return;
    busy = true; token = createToken(); controls(); show('gui_managed_media_checking');
    try {
      const result = await api.install(resumeId, select.value, token);
      resumeId = result.resumeId ?? undefined;
      if (result.ok) { prepared = false; installed = true; show('gui_managed_media_installed', result.version); }
      else if (result.code === 'CANCELLED') show('gui_managed_media_cancelled');
      else if (result.code === 'ASSET_APPROVAL_REQUIRED') show('gui_managed_media_declined');
      else if (result.code === 'ASSET_BUSY') show('gui_managed_media_busy');
      else if (result.code === 'MODEL_STORAGE_DIRECTORY_UNSET') show('gui_media_model_directory_unset');
      else if (result.code === 'ASSET_HTTP_UNAVAILABLE') show('gui_managed_media_http_unavailable');
      else if (result.code === 'ASSET_RANGE_UNAVAILABLE') show('gui_managed_media_range_unavailable');
      else show('gui_managed_media_failed');
    } catch { show('gui_managed_media_failed'); }
    finally { busy = false; token = undefined; updateProgressDisplay(meter, percent, null, null); if (!disposed) { applyCategory(); controls(); } }
  }
  async function registerSelected() {
    if (register.disabled) return;
    busy = true; controls();
    try {
      await api.registerModel(select.value);
      await onInstalled(select.value);
      show('gui_media_model_registered');
    } catch { show('gui_managed_media_failed'); }
    finally { busy = false; if (!disposed) { applyCategory(); controls(); } }
  }
  function stop() { if (token) { const current = token; cancel.disabled = true; void api.cancel(current).catch(() => {}); } }
  const unsubscribe = api.onProgress(progress => {
    if (!token || disposed) return;
    updateProgressDisplay(meter, percent, progress.phase === 'acquisition' ? progress.bytes : null, progress.total);
    if (progress.phase === 'acquisition' && progress.total > 0) {
      show('gui_managed_media_acquiring');
    } else if (progress.phase === 'verification') show('gui_managed_media_verifying');
    else if (progress.phase === 'extraction') show('gui_managed_media_extracting');
  });
  select.addEventListener('change', reset);
  preview.addEventListener('click', inspect);
  install.addEventListener('click', acquire);
  cancel.addEventListener('click', stop);
  register.addEventListener('click', registerSelected);
  reset();
  return { dispose() {
    document.removeEventListener('media-model-category', onCategory);
    disposed = true; stop(); unsubscribe();
    select.removeEventListener('change', reset); preview.removeEventListener('click', inspect);
    install.removeEventListener('click', acquire); cancel.removeEventListener('click', stop);
    register.removeEventListener('click', registerSelected);
  } };
}
