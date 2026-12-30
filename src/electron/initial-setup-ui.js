import { planSetupAssets, setupFeatures, describeSetupAsset, describeSetupFeature, describeSetupFeatureProgress, planSetupAssetAdditions } from '../domain/initial-setup-plan.js';
import { displayAssetName, displayTextModel, setupDisplayRows } from '../domain/setup-display-catalog.js';
import { runSetupSelection } from '../application/initial-setup.js';
import { requiredSetupLibraries, setupLibraries, requiredSetupModelFile, requiredSetupModelIndex } from '../domain/required-setup-items.js';

export function connectInitialSetup({ document, api, translate, notify, onConfigured }) {
  const find = id => document.querySelector('#initial-setup-' + id);
  const features = find('features'), preview = find('preview'), start = find('start'), cancel = find('cancel');
  const details = find('details'), progress = find('progress'), progressLabel = find('progress-label');
  const progressBar = find('progress-bar'), launch = find('launch'), refresh = find('refresh');
  const allAssets = planSetupAssets(setupFeatures.map(feature => feature.id));
  const selected = new Set(), rowViews = new Map();
  let items = [], observations = {}, plan = null, controller = null, operation = null, assetToken = null;
  let inspection = null, inspected = false, disposed = false, revision = 0, configureLibrary = false, configureModel = false;
  let failures = [];
  const show = key => { if (!disposed) notify(translate(key)); };
  const element = tag => document.createElement(tag);
  const table = element('table'), columns = element('colgroup'), head = element('thead'), headings = element('tr'), body = element('tbody');
  table.className = 'setup-feature-table';
  for (const key of ['select', 'name', 'feature', 'size', 'status']) {
    const column = element('col'); column.className = 'setup-column-' + key; columns.append(column);
  }
  const selectAll = element('input');
  selectAll.type = 'checkbox'; selectAll.className = 'ui-input';
  selectAll.setAttribute('aria-label', translate('setup_select_all'));
  selectAll.title = translate('setup_select_all');
  for (const key of ['select', 'name', 'feature', 'size', 'status']) {
    const cell = element('th'); cell.scope = 'col';
    if (key === 'select') cell.append(selectAll);
    else cell.textContent = translate('setup_column_' + key);
    headings.append(cell);
  }
  head.append(headings); table.append(columns, head, body); features.append(table);
  const formatSize = bytes => {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—';
    return bytes >= 1e9 ? Number((bytes / 1e9).toFixed(2)) + ' GB'
      : Number((bytes / 1e6).toFixed(1)) + ' MB';
  };
  const stateLabel = state => translate('setup_state_' + state);
  const required = item => item.kind === 'connection' && requiredSetupLibraries.some(l => l.backend === item.backend)
    || item.kind === 'model' && item.file === requiredSetupModelFile;
  const assetName = id => displayAssetName(id, translate('setup_precision_unknown'));
  const assetIds = item => item.kind === 'feature' ? item.assets : item.kind === 'asset' ? [item.id] : [];
  const itemState = item => {
    if (failures.some(f => (f.kind === 'library' && item.backend === f.id)
      || (f.kind === 'model' && item.kind === 'model' && (item.index ?? item.path) === f.id)
      || (f.kind === 'asset' && assetIds(item).includes(f.id)))) return 'failed';
    return item.kind === 'feature' ? describeSetupFeature(item.id, observations)
      : item.kind === 'asset' ? describeSetupAsset(item.id, observations[item.id]) : item.state;
  };
  const busyAsset = item => assetIds(item).find(id => observations[id]?.busy);
  const observationFor = item => item.kind === 'feature'
    ? { progress: describeSetupFeatureProgress(item.assets, allAssets, observations) }
    : observations[item.id];
  const stateText = (state, observation, includePercent = true) => {
    if (state !== 'busy') return stateLabel(state);
    const p = observation?.progress;
    const percent = includePercent && Number.isFinite(p?.bytes) && p.total > 0 ? ' ' + Math.min(100, Math.max(0, Math.floor(p.bytes * 100 / p.total))) + '%' : '';
    return stateLabel(p?.phase === 'acquisition' ? 'downloading' : 'busy') + percent;
  };
  const sync = () => {
    const assets = items.filter(item => !required(item) && !['busy', 'unknown', 'repair'].includes(itemState(item)));
    const count = assets.filter(item => selected.has(item.key)).length;
    selectAll.checked = count > 0 && count === assets.length;
    selectAll.indeterminate = count > 0 && count < assets.length;
    const busy = Boolean(controller);
    selectAll.disabled = busy || !inspected || !assets.length;
    for (const [key, view] of rowViews) {
      view.input.checked = selected.has(key);
      const state = itemState(view.item);
      view.input.disabled = required(view.item) || busy || !inspected || ['busy', 'unknown', 'repair'].includes(state);
    }
    const hasBackend = configureLibrary && items.some(item => item.kind === 'connection' && selected.has(item.key));
    const hasModel = configureModel && items.some(item => item.kind === 'model' && selected.has(item.key));
    launch.parentElement.hidden = !(hasBackend && hasModel);
    launch.disabled = busy || !(hasBackend && hasModel);
    preview.disabled = busy || !inspected || !selected.size;
    start.disabled = false; cancel.disabled = !busy; refresh.disabled = busy || Boolean(inspection);
  };
  const invalidate = () => { revision++; plan = null; details.textContent = ''; sync(); };
  const progressText = p => {
    if (!Number.isFinite(p?.bytes) || !Number.isFinite(p.total) || p.total <= 0) return '';
    const unit = p.total >= 1e9 ? 'GB' : 'MB', divisor = unit === 'GB' ? 1e9 : 1e6;
    const total = (p.total / divisor).toFixed(2);
    const received = (Math.min(p.total, Math.max(0, p.bytes)) / divisor).toFixed(2).padStart(total.length, ' ');
    const percent = String(Math.min(100, Math.max(0, Math.floor(p.bytes * 100 / p.total)))).padStart(3, ' ');
    return percent + '%  ' + received + ' / ' + total + ' ' + unit;
  };
  const renderView = (view, state, observation) => {
    if (view.state.dataset.state !== state) view.state.dataset.state = state;
    const label = stateText(state, observation, false);
    if (view.state.textContent !== label) view.state.textContent = label;
    const p = observation?.progress;
    view.meter.hidden = state !== 'busy';
    const rawAmount = state === 'busy' ? progressText(p) : '';
    const amount = rawAmount && view.item.kind === 'feature' ? translate('setup_progress_total') + ' ' + rawAmount : rawAmount;
    view.amount.hidden = !amount;
    if (view.amount.textContent !== amount) view.amount.textContent = amount;
    if (amount) {
      view.meter.max = p.total; view.meter.value = Math.min(p.total, Math.max(0, p.bytes));
    } else view.meter.removeAttribute('value');
    if (view.stop) view.stop.hidden = !busyAsset(view.item);
  };
  const renderStates = () => {
    pendingViews.clear();
    for (const view of rowViews.values()) {
      const item = view.item, observation = observationFor(item);
      const state = !inspected && assetIds(item).length ? 'checking' : itemState(item);
      renderView(view, state, observation);
    }
  };
  const pendingViews = new Map();
  let frame = null;
  const flushViews = () => {
    frame = null;
    for (const [view, update] of pendingViews) renderView(view, update.state, update.observation);
    pendingViews.clear();
  };
  const queueView = (view, state, observation) => {
    pendingViews.set(view, { state, observation });
    if (frame !== null) return;
    if (typeof requestAnimationFrame === 'function') frame = requestAnimationFrame(flushViews);
    else flushViews();
  };
  const renderRows = () => {
    body.replaceChildren(); rowViews.clear();
    for (const item of items) {
      const row = element('tr'); row.dataset.kind = item.kind; row.dataset.id = item.id;
      const selection = element('td'), input = element('input');
      input.type = 'checkbox'; input.className = 'ui-input'; input.value = item.key;
      input.setAttribute('aria-label', item.name);
      input.addEventListener('change', () => {
        if (required(item)) { selected.add(item.key); sync(); return; }
        if (input.checked) {
          selected.add(item.key);
        } else selected.delete(item.key);
        invalidate();
      });
      selection.append(input);
      const name = element('th'); name.scope = 'row'; name.textContent = item.name;
      const feature = element('td'); feature.textContent = item.feature;
      const size = element('td'); size.textContent = item.kind === 'connection' && !item.bytes
        ? translate('setup_size_unavailable') : formatSize(item.bytes);
      const status = element('td'), state = element('span'), meter = element('progress'), amount = element('span');
      state.className = 'setup-feature-state'; meter.className = 'setup-feature-progress'; meter.hidden = true;
      amount.className = 'setup-feature-amount'; amount.hidden = true;
      if (required(item)) {
        const badge = element('span'); badge.textContent = translate('setup_required'); status.append(badge);
      }
      meter.setAttribute('aria-label', item.name); status.append(state, amount, meter);
      let stopButton = null;
      if (assetIds(item).length) {
        stopButton = element('button'); stopButton.type = 'button'; stopButton.className = 'ui-button';
        stopButton.textContent = translate('setup_cancel'); stopButton.hidden = true;
        stopButton.setAttribute('aria-label', translate('setup_cancel') + ' · ' + item.name);
        stopButton.addEventListener('click', async () => {
          const id = busyAsset(item);
          if (!id) return;
          if (controller && operation === 'asset:' + id && assetToken) stop();
          else {
            try { await api.managedMediaAssets.cancelAsset(id); } catch { show('setup_failed'); }
            invalidate(); void refreshStatuses();
          }
        });
        status.append(stopButton);
      }
      row.append(selection, name, feature, size, status); body.append(row);
      rowViews.set(item.key, { item, input, state, amount, meter, stop: stopButton });
    }
    renderStates(); sync();
  };
  const refreshStatuses = () => {
    if (inspection) return inspection;
    inspected = false; observations = {}; renderStates();
    inspection = (async () => {
      let next = 0;
      const worker = async () => {
        while (!disposed && next < allAssets.length) {
          const id = allAssets[next++].id;
          try { observations[id] = await api.managedMediaAssets.status(id); }
          catch { observations[id] = { unavailable: true }; }
        }
      };
      await Promise.all([worker(), worker()]);
      const display = setupDisplayRows();
      const featureItems = display.features.map(f => ({
        kind: 'feature', key: 'feature:' + f.id, id: f.id, assets: f.assets, name: assetName(f.primary),
        bytes: planSetupAssets([f.id]).reduce((sum, a) => sum + a.bytes, 0),
        feature: translate('setup_feature_' + f.id)
      }));
      const assetItems = display.supporting.map(id => ({
        kind: 'asset', key: 'asset:' + id, id, name: assetName(id),
        bytes: allAssets.find(a => a.id === id).bytes, feature: translate('setup_supporting_asset')
      }));
      let connections = [], models = [];
      try {
        const [settings, catalog, files] = await Promise.all([
          api.models.getSettings(), api.textModels.list(), api.models.listKoboldCppModelFiles('main')
        ]);
        const profiles = settings.connection_profiles ?? [];
        const active = profiles.find(p => p.id === settings.active_connection_profile_id);
        configureLibrary = !active || active.local_backend === 'unconfigured';
        configureModel = !settings.model_file;
        const defaults = setupLibraries.map(library => ({ ...library, local_backend: library.backend }));
        const presets = defaults.map(d => ({ ...d, ...profiles.find(p => p.id === d.id), local_backend: d.local_backend }));
        connections = await Promise.all(presets.map(async p => {
          let state = 'unknown';
          try { state = (await api.initialSetup.inspect(p.local_backend)).installed ? 'installed' : 'missing'; } catch {}
          let quote;
          try { quote = await api.initialSetup.quote(p.local_backend); } catch {}
          return { kind: 'connection', key: 'connection:' + p.id, id: p.id, name: setupLibraries.find(l => l.backend === p.local_backend).name,
            backend: p.local_backend, feature: translate('setup_llm_library'), state, bytes: quote?.bytes };
        }));
        const matched = new Set();
        models = catalog.map((model, index) => {
          const file = files.find(f => f.name?.toLowerCase() === model.file?.toLowerCase());
          if (file) matched.add(file.path);
          return { kind: 'model', key: 'model:catalog:' + index, id: 'catalog:' + index, file: model.file, name: displayTextModel(model),
            feature: translate('setup_llm_model'), bytes: model.bytes, index, path: file?.path, state: file ? 'installed' : 'missing' };
        });
        const requiredIndex = requiredSetupModelIndex(catalog);
        models = [models[requiredIndex], ...models.filter((_, index) => index !== requiredIndex)];
        models.push(...files.filter(f => !matched.has(f.path)).map(f => ({
          kind: 'model', key: 'model:file:' + f.path, id: 'file:' + f.path, name: f.name,
          feature: translate('setup_llm_model'), bytes: f.bytes, path: f.path, state: 'installed'
        })));
      } catch { show('setup_failed'); }
      if (disposed) return;
      items = [...connections, ...models, ...featureItems, ...assetItems];
      for (const key of selected) if (!items.some(item => item.key === key)) selected.delete(key);
      for (const item of items.filter(required)) selected.add(item.key);
      inspected = true; renderRows();
    })().finally(() => { inspection = null; if (!disposed) sync(); });
    sync(); return inspection;
  };
  const manualRefresh = () => { invalidate(); void refreshStatuses(); };
  const changeAll = () => {
    for (const item of items.filter(i => !required(i) && !['busy', 'unknown', 'repair'].includes(itemState(i)))) {
      if (selectAll.checked) selected.add(item.key); else selected.delete(item.key);
    }
    invalidate();
  };
  const showPreview = async (forExecution = false) => {
    forExecution = forExecution === true;
    const current = ++revision;
    if (!inspected) await refreshStatuses();
    if (disposed || current !== revision) return;
    plan = null;
    const chosen = items.filter(item => selected.has(item.key));
    const libraries = chosen.filter(item => item.kind === 'connection');
    const models = chosen.filter(item => item.kind === 'model');
    const ids = [...new Set(chosen.flatMap(assetIds))];
    const additions = planSetupAssetAdditions(ids, observations);
    if (additions.blocked.length && !forExecution) { show('setup_blocked'); sync(); return; }
    let modelPreviews;
    try { modelPreviews = forExecution ? [] : await Promise.all(models.filter(model => !model.path).map(model => api.textModels.catalogPreview(model.index))); }
    catch { if (current === revision) show('setup_failed'); return; }
    if (disposed || current !== revision) return;
    if (libraries.length || models.length || additions.acquire.length || additions.register.length) {
      plan = { libraries, models, assets: ids, configureLibrary, configureModel,
        startBackend: Boolean(configureLibrary && configureModel && libraries.length && models.length && launch.checked) };
    }
    details.textContent = [
      ...libraries.map(library => library.name + ' · ' + stateLabel(library.state)),
      ...(libraries.some(l => l.state === 'missing') ? [translate('setup_backend_size_notice')] : []),
      ...models.map(model => model.name + ' · ' + formatSize(model.bytes)),
      ...modelPreviews.map(p => [p.directory, p.pageUrl, 'SHA-256: ' + p.sha256].join(' · ')),
      ...(configureLibrary && libraries.length ? [translate('setup_initial_selection') + ' · ' + libraries[0].name] : []),
      ...(configureModel && models.length ? [translate('setup_initial_selection') + ' · ' + models[0].name] : []),
      ...(ids.includes('kobold-whisper-small-q5') ? [translate('setup_transcription_backend_notice')] : []),
      translate('setup_additional_size') + ' · ' + formatSize(additions.bytes),
      ...allAssets.filter(a => ids.includes(a.id)).map(a => assetName(a.id) + ' · ' + stateLabel(describeSetupAsset(a.id, observations[a.id])) + ' · ' + a.license),
      ...(additions.register.length ? [translate('setup_will_register')] : [])
    ].join('\n');
    show(plan ? 'setup_ready' : 'setup_already_installed'); sync();
  };
  const ports = {
    inspectBackend: id => api.initialSetup.inspect(id),
    installBackend: id => id === 'llama-cpp' ? api.models.installLlamaCpp() : api.models.installKoboldCpp('auto'),
    previewText: index => api.textModels.catalogPreview(index),
    installText: id => api.textModels.install({ id, select: true }),
    acquireText: (id, select) => api.textModels.install({ id, select }),
    selectText: path => api.models.selectInstalledKoboldCppModelFile('main', path),
    selectBackend: (id, profileId) => api.initialSetup.select(id, profileId),
    startBackend: async id => {
      const result = id === 'llama-cpp' ? await api.models.startLlamaCpp() : await api.models.startKoboldCpp();
      if (result.state !== 'running') throw new Error('Local runtime did not start.');
    },
    inspectAsset: id => api.managedMediaAssets.status(id),
    installAsset: async (id, resumeId) => {
      assetToken = crypto.randomUUID();
      try { return await api.managedMediaAssets.install(resumeId, id, assetToken); }
      finally { assetToken = null; }
    },
    registerAsset: id => api.managedMediaAssets.registerModel(id, 'companion'),
  };
  const stop = () => {
    if (!controller) return;
    controller.abort();
    if (operation?.startsWith('text-model:')) void api.textModels.cancel().catch(() => {});
    if (assetToken) void api.managedMediaAssets.cancel(assetToken).catch(() => {});
    progressLabel.textContent = translate('setup_stopping');
  };
  const startSetup = async () => {
    if (controller) { progress.hidden = false; return; }
    await showPreview(true);
    if (!plan || controller) return;
    const chosenPlan = plan;
    failures = []; controller = new AbortController(); sync(); renderStates();
    let completed = false;
    try {
      failures = await runSetupSelection(chosenPlan, ports, { signal: controller.signal, onStep: name => {
        operation = name; progress.hidden = false; progressBar.removeAttribute('value');
        progressLabel.textContent = translate('setup_step_' + (name.startsWith('asset:') ? 'asset'
          : name.startsWith('text-model:') ? 'text-model' : name));
      } });
      completed = failures.length === 0; show(completed ? 'setup_complete' : 'setup_failed');
    } catch { show(controller.signal.aborted ? 'setup_cancelled' : 'setup_failed'); }
    finally {
      try { await onConfigured('items'); } catch {}
      progress.hidden = true; progressLabel.textContent = ''; progressBar.removeAttribute('value');
      controller = null; operation = null; plan = null;
      if (completed) { selected.clear(); for (const item of items.filter(required)) selected.add(item.key); launch.checked = false; }
      await refreshStatuses(); sync();
    }
  };
  const progressDispose = api.managedMediaAssets.onProgress?.(p => {
    if (!p?.assetId || !allAssets.some(a => a.id === p.assetId)) return;
    if (!['complete', 'failed'].includes(p.phase)) {
      if (!controller && !observations[p.assetId]?.busy) invalidate();
      observations[p.assetId] = { ...observations[p.assetId], busy: true, progress: p };
      for (const view of rowViews.values()) {
        if (assetIds(view.item).includes(p.assetId)) {
          queueView(view, itemState(view.item), observationFor(view.item));
        }
      }
    } else {
      const previous = observations[p.assetId];
      observations[p.assetId] = { ...previous, busy: false, progress: null,
        ...(p.phase === 'complete' ? { installed: true } : {}) };
      for (const view of rowViews.values()) {
        if (assetIds(view.item).includes(p.assetId)) queueView(view, itemState(view.item), observationFor(view.item));
      }
      if (!controller) { invalidate(); void refreshStatuses(); }
    }
    if (controller) {
      progress.hidden = false; progressLabel.textContent = stateText('busy', { progress: p }) + ' · ' + p.assetId;
      if (Number.isSafeInteger(p.bytes) && p.total > 0) { progressBar.max = p.total; progressBar.value = Math.min(p.bytes, p.total); }
      else progressBar.removeAttribute('value');
    }
  });
  const textProgressDispose = api.textModels.onProgress?.(p => {
    if (!controller || !operation?.startsWith('text-model:')) return;
    const model = plan?.models[Number(operation.slice('text-model:'.length))];
    const view = model && rowViews.get(model.key);
    if (view) {
      queueView(view, 'busy', { progress: { phase: 'acquisition', bytes: p.received, total: p.total } });
    }
  });
  let visibility;
  if (typeof IntersectionObserver === 'function') {
    visibility = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && !inspected && !inspection && !controller) void refreshStatuses();
    });
    const panel = document.querySelector('#initial-setup'); if (panel) visibility.observe(panel);
  } else void refreshStatuses();
  selectAll.addEventListener('change', changeAll); refresh.addEventListener('click', manualRefresh);
  launch.addEventListener('change', invalidate); preview.addEventListener('click', showPreview);
  start.addEventListener('click', startSetup); cancel.addEventListener('click', stop);
  sync();
  return { dispose() {
    disposed = true; stop(); visibility?.disconnect(); progressDispose?.(); textProgressDispose?.();
    if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    pendingViews.clear();
    selectAll.removeEventListener('change', changeAll); refresh.removeEventListener('click', manualRefresh);
    launch.removeEventListener('change', invalidate); preview.removeEventListener('click', showPreview);
    start.removeEventListener('click', startSetup); cancel.removeEventListener('click', stop);
  } };
}
