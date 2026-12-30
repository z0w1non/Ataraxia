import { planSetupAssets, setupFeatures } from '../domain/initial-setup-plan.js';
import { runInitialSetup } from '../application/initial-setup.js';

export function connectInitialSetup({ document, api, translate, onConfigured }) {
  const backend = document.querySelector('#initial-setup-backend');
  const model = document.querySelector('#initial-setup-model');
  const features = document.querySelector('#initial-setup-features');
  const preview = document.querySelector('#initial-setup-preview');
  const start = document.querySelector('#initial-setup-start');
  const cancel = document.querySelector('#initial-setup-cancel');
  const details = document.querySelector('#initial-setup-details');
  const status = document.querySelector('#initial-setup-status');
  const launch = document.querySelector('#initial-setup-launch');
  if (![backend, model, features, preview, start, cancel, details, status, launch].every(Boolean)) throw new Error('Setup controls missing.');
  let catalog = [], plan = null, controller = null, operation = null, assetToken = null, disposed = false;
  const show = key => { if (!disposed) status.textContent = translate(key); };
  const featureIds = () => [...features.querySelectorAll('input:checked')].map(input => input.value);
  const controls = () => {
    const busy = Boolean(controller);
    backend.disabled = model.disabled = launch.disabled = preview.disabled = busy || !catalog.length;
    for (const input of features.querySelectorAll('input')) input.disabled = busy;
    start.disabled = busy || !plan;
    cancel.disabled = !busy;
  };
  let revision = 0;
  const invalidate = () => { revision++; plan = null; details.textContent = ''; controls(); };
  for (const feature of setupFeatures) {
    const label = document.createElement('label');
    label.className = 'ui-label';
    const input = document.createElement('input');
    input.type = 'checkbox'; input.value = feature.id; input.className = 'ui-input';
    label.append(input, document.createTextNode(' ' + translate('setup_feature_' + feature.id)));
    features.append(label);
  }
  const showPreview = async () => {
    plan = null; controls();
    const index = Number(model.value);
    if (!catalog[index]) return;
    const assets = planSetupAssets(featureIds());
    if (backend.value !== 'koboldcpp' && assets.some(item => ['kobold-whisper-small-q5', 'nomic-embed-text-v15-q8'].includes(item.id))) {
      plan = null; details.textContent = ''; show('setup_kobold_required'); controls(); return;
    }
    const current = ++revision;
    let modelPreview;
    try { modelPreview = await api.textModels.catalogPreview(index); }
    catch { if (current === revision) show('setup_failed'); return; }
    if (disposed || current !== revision) return;
    plan = { backend: backend.value, modelIndex: index, assets: assets.map(asset => asset.id), startBackend: launch.checked };
    const size = bytes => (bytes / 1024 ** 3).toFixed(2) + ' GiB';
    details.textContent = [translate('setup_download_notice') + ': ' + modelPreview.directory,
      catalog[index].label + ' · ' + size(catalog[index].bytes) + ' · ' + catalog[index].license,
      modelPreview.pageUrl, 'SHA-256: ' + modelPreview.sha256, ...assets.map(asset => asset.label + ' · ' + size(asset.bytes) + ' · ' + asset.license),
      translate('setup_backend_size_notice')].join('\n');
    show('setup_ready'); controls();
  };
  const ports = {
    inspectBackend: id => api.initialSetup.inspect(id),
    installBackend: id => id === 'llama-cpp' ? api.models.installLlamaCpp() : api.models.installKoboldCpp('auto'),
    previewText: index => api.textModels.catalogPreview(index),
    installText: id => api.textModels.install({ id, select: true }),
    selectBackend: id => api.initialSetup.select(id),
    startBackend: async id => {
      const result = id === 'llama-cpp' ? await api.models.startLlamaCpp() : await api.models.startKoboldCpp();
      if (result.state !== 'running') throw new Error('Local runtime did not start.');
    },
    inspectAsset: id => api.managedMediaAssets.status(id),
    installAsset: async id => {
      assetToken = crypto.randomUUID();
      try { return await api.managedMediaAssets.install(undefined, id, assetToken); }
      finally { assetToken = null; }
    },
    registerAsset: id => api.managedMediaAssets.registerModel(id, true),
  };
  const startSetup = async () => {
    if (!plan || controller) return;
    controller = new AbortController(); controls();
    try {
      await runInitialSetup(plan, ports, { signal: controller.signal, onStep: name => {
        operation = name; show('setup_step_' + (name.startsWith('asset:') ? 'asset' : name));
        if (name.startsWith('asset:')) status.textContent += ' · ' + name.slice(6);
      } });
      show('setup_complete');
    } catch { show(controller.signal.aborted ? 'setup_cancelled' : 'setup_failed'); }
    finally {
      try { await onConfigured(); } catch { /* 保存済みの取得結果は保持する。 */ }
      controller = null; operation = null; plan = null; controls();
    }
  };
  const stop = () => {
    if (!controller) return;
    controller.abort();
    if (operation === 'text-model') void api.textModels.cancel().catch(() => {});
    if (assetToken) void api.managedMediaAssets.cancel(assetToken).catch(() => {});
    show('setup_stopping');
  };
  const change = () => { invalidate(); status.textContent = ''; };
  launch.addEventListener('change', change);
  backend.addEventListener('change', change); model.addEventListener('change', change);
  features.addEventListener('change', change); preview.addEventListener('click', showPreview);
  start.addEventListener('click', startSetup); cancel.addEventListener('click', stop);
  void api.textModels.list().then(models => {
    if (disposed) return;
    catalog = models;
    model.replaceChildren(...models.map((item, index) => {
      const option = document.createElement('option'); option.value = String(index); option.textContent = item.label; return option;
    }));
    const preferred = models.findIndex(item => item.file === 'Qwen3-4B-Q4_K_M.gguf');
    model.value = String(Math.max(0, preferred)); controls();
  }).catch(() => { show('setup_failed'); controls(); });
  return { dispose() { disposed = true; stop();
    launch.removeEventListener('change', change);
    backend.removeEventListener('change', change); model.removeEventListener('change', change);
    features.removeEventListener('change', change); preview.removeEventListener('click', showPreview);
    start.removeEventListener('click', startSetup); cancel.removeEventListener('click', stop);
  } };
}
