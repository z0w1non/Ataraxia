import { planSetupAssets, setupFeatures, describeSetupAsset, describeSetupFeature, describeSetupFeatureProgress, planSetupAssetAdditions } from '../domain/initial-setup-plan.js';
import { displayAssetName, displayTextModel, setupDisplayRows } from '../domain/setup-display-catalog.js';
import { runSetupSelection } from '../application/initial-setup.js';
import { requiredSetupLibraries, setupLibraries, requiredSetupModelFile, requiredSetupModelIndex } from '../domain/required-setup-items.js';
import { curatedTextModels } from '../domain/curated-text-models.js';
import { createSetupInspectionCache } from './setup-inspection-cache.js';

// 応答しない確認処理が後続の表示更新を止めないようにする。
export function withSetupInspectionTimeout(operation, timeoutMs = 20000, signal) {
  let timer, abort;
  return Promise.race([Promise.resolve().then(operation), new Promise((_, reject) => {
    abort = () => reject(new Error('Setup inspection cancelled.'));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener('abort', abort, { once: true });
    timer = setTimeout(() => reject(new Error('Setup inspection timed out.')), timeoutMs);
  })]).finally(() => { clearTimeout(timer); signal?.removeEventListener('abort', abort); });
}

export function connectInitialSetup({ document, api, translate, notify, onConfigured, inspectionCache }) {
  if (!inspectionCache) {
    let storage; try { storage = globalThis.localStorage; } catch {}
    inspectionCache = createSetupInspectionCache(storage);
  }
  const find = id => document.querySelector('#initial-setup-' + id);
  const features = find('features'), preview = find('preview'), start = find('start'), cancel = find('cancel');
  const details = find('details'), progress = find('progress'), progressLabel = find('progress-label');
  const progressList = find('progress-list'), launch = find('launch'), refresh = find('refresh');
  const jobViews = new Map();
  const inspectionLifetime = new AbortController();
  const inspectWithDeadline = (operation, timeout = 20000) => withSetupInspectionTimeout(operation, timeout, inspectionLifetime.signal);
  const allAssets = planSetupAssets(setupFeatures.map(feature => feature.id));
  const selected = new Set(), rowViews = new Map();
  let items = [], observations = {}, plan = null, controller = null, activeTextModel = null, backendToken = null;
  const assetTokens = new Map();
  let inspection = null, inspected = false, inventoryPending = true, disposed = false, revision = 0, configureLibrary = false, configureModel = false;
  const dirty = new Set();
  let lastRevisions = null;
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
  // 一覧の構造は導入状態の検査を待たずに表示する。
  const display = setupDisplayRows();
  const featureItems = display.features.map(f => ({
    kind: 'feature', key: 'feature:' + f.id, id: f.id, assets: f.assets, name: assetName(f.primary),
    bytes: planSetupAssets([f.id]).reduce((sum, a) => sum + a.bytes, 0), feature: translate('setup_feature_' + f.id)
  }));
  const assetItems = display.supporting.map(id => ({
    kind: 'asset', key: 'asset:' + id, id, name: assetName(id),
    bytes: allAssets.find(a => a.id === id).bytes, feature: translate('setup_supporting_asset')
  }));
  const initialItems = [
    ...setupLibraries.map(l => ({ kind: 'connection', key: 'connection:' + l.id, id: l.id,
      name: l.name, backend: l.backend, feature: translate('setup_llm_library'), state: 'checking' })),
    { kind: 'model', key: 'model:required', id: 'required', file: requiredSetupModelFile,
      name: requiredSetupModelFile, feature: translate('setup_llm_model'), state: 'checking' },
    ...featureItems, ...assetItems
  ];
  const itemState = item => {
    if (failures.some(f => (f.kind === 'library' && item.backend === f.id)
      || (f.kind === 'model' && item.kind === 'model' && (item.index ?? item.path) === f.id)
      || (f.kind === 'asset' && assetIds(item).includes(f.id)))) return 'failed';
    return item.kind === 'feature' ? describeSetupFeature(item.id, observations)
      : item.kind === 'asset' ? describeSetupAsset(item.id, observations[item.id]) : item.state;
  };
  const displayState = item => {
    if (!inspected && ((inventoryPending && ['connection', 'model'].includes(item.kind))
        || assetIds(item).some(id => !observations[id]))) return 'checking';
    return itemState(item);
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
    const assets = items.filter(item => !required(item) && !['checking', 'busy', 'unknown', 'repair'].includes(displayState(item)));
    const count = assets.filter(item => selected.has(item.key)).length;
    selectAll.checked = count > 0 && count === assets.length;
    selectAll.indeterminate = count > 0 && count < assets.length;
    const busy = Boolean(controller);
    selectAll.disabled = busy || !inspected || !assets.length;
    for (const [key, view] of rowViews) {
      view.input.checked = selected.has(key);
      const state = displayState(view.item);
      view.input.disabled = required(view.item) || busy || ['checking', 'busy', 'unknown', 'repair'].includes(state);
    }
    const hasBackend = configureLibrary && items.some(item => item.kind === 'connection' && selected.has(item.key));
    const hasModel = configureModel && items.some(item => item.kind === 'model' && selected.has(item.key));
    launch.parentElement.hidden = !(hasBackend && hasModel);
    launch.disabled = busy || !(hasBackend && hasModel);
    preview.disabled = busy || Boolean(inspection) || !inspected || !selected.size;
    start.disabled = busy || Boolean(inspection) || !inspected || items.some(item => selected.has(item.key)
      && ['checking', 'unknown', 'busy', 'repair'].includes(itemState(item)));
    cancel.disabled = !busy; refresh.disabled = busy || Boolean(inspection);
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
      const state = displayState(item);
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
      const size = element('td');
      if (item.kind === 'connection' && !item.bytes) {
        size.textContent = '—';
        size.title = translate('setup_size_unavailable');
        size.setAttribute('aria-label', size.title);
      } else size.textContent = formatSize(item.bytes);
      const status = element('td'), state = element('span'), meter = element('progress'), amount = element('span');
      state.className = 'setup-feature-state'; meter.className = 'setup-feature-progress'; meter.hidden = true;
      amount.className = 'setup-feature-amount'; amount.hidden = true;
      if (required(item)) {
        const badge = element('span'); badge.className = 'setup-feature-required';
        badge.textContent = translate('setup_required'); status.append(badge);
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
          if (assetTokens.has(id)) await api.managedMediaAssets.cancel(assetTokens.get(id)).catch(() => {});
          else {
            try { await api.managedMediaAssets.cancelAsset(id); } catch { show('setup_failed'); }
            invalidate(); void refreshStatuses();
          }
        });
        status.append(stopButton);
      }
      row.append(selection, name, feature, size, status); body.append(row);
      rowViews.set(item.key, { item, input, state, size, amount, meter, stop: stopButton });
    }
    renderStates(); sync();
  };
  const refreshStatuses = (force = false) => {
    if (inspection) return inspection;
    if (!inspected && !inspectionCache.snapshot()) { inventoryPending = true; renderStates(); }
    inspection = (async () => {
      let revisions = {};
      try { revisions = await inspectWithDeadline(() => api.initialSetup.revisions?.(), 3000) ?? {}; } catch {}
      if (disposed) return;
      if (!force && inspected && !dirty.size && revisions.inventory && lastRevisions
          && Object.keys(revisions).length === Object.keys(lastRevisions).length
          && Object.entries(revisions).every(([key, value]) => value && value === lastRevisions[key])
          && setupLibraries.every(library => inspectionCache.read('quote', library.backend)?.fresh)) return;
      let failed = false;
      let reported = false;
      const reportFailure = () => { if (!reported) { reported = true; show('setup_recheck_failed'); } };
      const unchanged = key => revisions[key] && inspectionCache.read('revision', key)?.value === revisions[key];
      const remember = key => { if (revisions[key]) inspectionCache.write('revision', key, revisions[key]); };
      let next = 0;
      const worker = async () => {
        while (!disposed && next < allAssets.length) {
          const id = allAssets[next++].id;
          const cached = inspectionCache.read('status', 'asset:' + id);
          const key = 'asset:' + id;
          if (!force && !dirty.has(key) && cached && (revisions[key] ? unchanged(key) : cached.fresh)) continue;
          try {
            const result = await inspectWithDeadline(() => api.managedMediaAssets.status(id));
            if (!result.unavailable && !result.busy) {
              inspectionCache.write('status', key, result); dirty.delete(key); remember(key);
              observations[id] = result;
            } else { if (!result.busy) failed = true; if (!observations[id] || result.busy) observations[id] = result; }
          } catch { failed = true; observations[id] ??= { unavailable: true }; }
          for (const view of rowViews.values()) {
            if (assetIds(view.item).includes(id) && assetIds(view.item).every(asset => observations[asset])) {
              queueView(view, itemState(view.item), observationFor(view.item));
            }
          }
          sync();
        }
      };
      const assetInspection = Promise.all([worker(), worker()]);
      let connections = [], models = [], inventoryFailed = false;
      try {
        const [settings, catalog, registeredFiles, storedFiles] = await inspectWithDeadline(() => Promise.all([
          api.models.getSettings(), api.textModels.list(), api.models.listKoboldCppModelFiles('main'), api.initialSetup.listStoredModels()
        ]));
        const files = [...registeredFiles, ...storedFiles.filter(file => !registeredFiles.some(entry => entry.path === file.path))];
        const profiles = settings.connection_profiles ?? [];
        const active = profiles.find(p => p.id === settings.active_connection_profile_id);
        configureLibrary = !active || active.local_backend === 'unconfigured';
        configureModel = !settings.model_file;
        const defaults = setupLibraries.map(library => ({ ...library, local_backend: library.backend }));
        const presets = defaults.map(d => ({ ...d, ...profiles.find(p => p.id === d.id), local_backend: d.local_backend }));
        connections = presets.map(p => ({ kind: 'connection', key: 'connection:' + p.id, id: p.id,
          name: setupLibraries.find(l => l.backend === p.local_backend).name, backend: p.local_backend,
          feature: translate('setup_llm_library'), state: inspectionCache.read('status', 'backend:' + p.local_backend)?.value ?? 'checking',
          bytes: inspectionCache.read('quote', p.local_backend)?.value }));
        const matched = new Set();
        models = catalog.map((model, index) => {
          const file = files.find(f => f.name?.split(/[\\/]/u).at(-1)?.toLowerCase() === model.file?.toLowerCase());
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
      } catch {
        inventoryFailed = true; failed = true;
        const previous = items.filter(item => ['connection', 'model'].includes(item.kind));
        const fallback = previous.length ? previous : initialItems.filter(item => ['connection', 'model'].includes(item.kind));
        connections = fallback.filter(item => item.kind === 'connection');
        models = fallback.filter(item => item.kind === 'model');
      }
      if (disposed) return;
      inventoryPending = false;
      items = [...connections, ...models, ...featureItems, ...assetItems];
      for (const key of selected) if (!items.some(item => item.key === key)) selected.delete(key);
      for (const item of items.filter(required)) selected.add(item.key);
      renderRows();
      const backendInspection = Promise.all(connections.map(async item => {
        const cached = inspectionCache.read('status', 'backend:' + item.backend);
        if (cached) item.state = cached.value;
        item.bytes = inspectionCache.read('quote', item.backend)?.value;
        const key = 'backend:' + item.backend;
        const quoteChanged = revisions[key] && !unchanged(key);
        // 容量照会の完了を導入状態の表示に依存させない。
        void (async () => {
          if (!force && !quoteChanged && inspectionCache.read('quote', item.backend)?.fresh) return;
          try {
            const quote = await api.initialSetup.quote(item.backend);
            if (disposed || !Number.isSafeInteger(quote?.bytes) || quote.bytes <= 0 || !items.includes(item)) return;
            inspectionCache.write('quote', item.backend, quote.bytes);
            item.bytes = quote.bytes;
            const current = rowViews.get(item.key);
            if (current?.item !== item) return;
            current.size.textContent = formatSize(item.bytes);
            current.size.title = '';
            current.size.removeAttribute('aria-label');
          } catch { if (item.bytes) reportFailure(); }
        })();
        if (force || dirty.has(key) || !cached || (revisions[key] ? !unchanged(key) : !cached.fresh)) {
          try {
            item.state = (await inspectWithDeadline(() => api.initialSetup.inspect(item.backend))).installed ? 'installed' : 'missing';
            inspectionCache.write('status', 'backend:' + item.backend, item.state);
            dirty.delete('backend:' + item.backend);
            remember(key);
          } catch { failed = true; item.state = 'unknown'; }
        }
        const view = rowViews.get(item.key);
        if (disposed || view?.item !== item) return;
        renderView(view, item.state); sync();
      }));
      await Promise.all([assetInspection, backendInspection]);
      if (disposed) return;
      if (!inventoryFailed && models.some(model => Number.isSafeInteger(model.index))) {
        inspectionCache.write('status', 'inventory', [...connections, ...models.filter(model => Number.isSafeInteger(model.index))]
          .map(({ path, ...item }) => item));
      }
      if (!failed) lastRevisions = revisions;
      if (failed) reportFailure();
      for (const key of selected) if (!items.some(item => item.key === key)) selected.delete(key);
      for (const item of items.filter(required)) selected.add(item.key);
      inspected = !inventoryFailed || inspected; renderRows();
    })().finally(() => { inspection = null; if (!disposed) sync(); });
    sync(); return inspection;
  };
  const manualRefresh = () => { invalidate(); void refreshStatuses(true); };
  const changeAll = () => {
    for (const item of items.filter(i => !required(i) && !['checking', 'busy', 'unknown', 'repair'].includes(displayState(i)))) {
      if (selectAll.checked) selected.add(item.key); else selected.delete(item.key);
    }
    invalidate();
  };
  const appendText = (parent, tag, value) => {
    const node = element(tag); node.textContent = value; parent.append(node); return node;
  };
  const renderPreview = ({ libraries, models, additions, modelPreviews, ids }) => {
    details.replaceChildren();
    appendText(details, 'h3', translate('setup_preview'));
    const entries = [
      ...libraries.filter(l => l.state !== 'installed').map(l => ({ name: l.name, feature: l.feature, state: l.state, bytes: l.bytes })),
      ...models.filter(m => m.state !== 'installed').map(m => ({ name: m.name, feature: m.feature, state: m.state, bytes: m.bytes })),
      ...allAssets.filter(a => additions.acquire.includes(a.id) || additions.register.includes(a.id)).map(a => ({
        name: assetName(a.id), feature: translate('setup_supporting_asset'),
        state: describeSetupAsset(a.id, observations[a.id]), license: a.license, bytes: a.bytes
      }))
    ];
    appendText(details, 'p', translate('setup_target_count') + ' · ' + entries.length);
    appendText(details, 'p', translate('setup_additional_size') + ' · ' + formatSize(additions.bytes
      + [...libraries, ...models].filter(m => m.state !== 'installed').reduce((sum, m) => sum + (m.bytes || 0), 0)));
    if (!entries.length) appendText(details, 'p', translate('setup_already_installed'));
    else {
      const table = element('table'); table.className = 'setup-preview-table';
      const head = element('thead'), header = element('tr'), body = element('tbody');
      for (const key of ['name', 'feature', 'size', 'status']) {
        const cell = appendText(header, 'th', translate('setup_column_' + key)); cell.scope = 'col';
      }
      head.append(header); table.append(head, body);
      for (const entry of entries) {
        const row = element('tr'); const name = appendText(row, 'th', entry.name); name.scope = 'row';
        if (entry.license) {
          const info = element('details'); appendText(info, 'summary', translate('setup_license'));
          appendText(info, 'span', entry.license); name.append(info);
        }
        appendText(row, 'td', entry.feature); appendText(row, 'td', formatSize(entry.bytes));
        appendText(row, 'td', stateLabel(entry.state)); body.append(row);
      }
      details.append(table);
    }
    for (const p of modelPreviews) {
      const info = element('details'); appendText(info, 'summary', p.directory);
      appendText(info, 'p', [p.pageUrl, 'SHA-256: ' + p.sha256].join(' · ')); details.append(info);
    }
    if (configureLibrary && libraries.length) appendText(details, 'p', translate('setup_initial_selection') + ' · ' + libraries[0].name);
    if (configureModel && models.length) appendText(details, 'p', translate('setup_initial_selection') + ' · ' + models[0].name);
    if (libraries.some(l => l.state === 'missing')) appendText(details, 'p', translate('setup_backend_size_notice'));
    if (ids.includes('kobold-whisper-small-q5')) appendText(details, 'p', translate('setup_transcription_backend_notice'));
    if (additions.register.length) appendText(details, 'p', translate('setup_will_register'));
  };
  const showPreview = async (forExecution = false) => {
    forExecution = forExecution === true;
    const current = ++revision;
    if (!inspected) await refreshStatuses();
    if (disposed || current !== revision) return;
    plan = null;
    const chosen = items.filter(item => selected.has(item.key));
    if (chosen.some(item => ['checking', 'unknown', 'busy', 'repair'].includes(itemState(item)))) {
      show('setup_blocked'); sync(); return;
    }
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
    renderPreview({ libraries, models, additions, modelPreviews, ids });
    show(plan ? 'setup_ready' : 'setup_already_installed'); sync();
  };
  const ports = {
    inspectBackend: id => api.initialSetup.inspect(id),
    installBackend: async id => {
      backendToken = crypto.randomUUID();
      try { return await api.initialSetup.installBackend(id, backendToken); }
      finally { backendToken = null; }
    },
    previewText: index => api.textModels.catalogPreview(index),
    installText: id => api.textModels.install({ id, select: true }),
    acquireText: async (id, select, model) => {
      activeTextModel = model;
      try {
        const result = await api.textModels.install({ id, select });
        const view = model && rowViews.get(model.key);
        if (view) { view.item.state = 'installed'; queueView(view, 'installed', null); }
        return result;
      } finally { activeTextModel = null; }
    },
    selectText: path => api.initialSetup.selectTextModel(path),
    selectBackend: (id, profileId) => api.initialSetup.select(id, profileId),
    startBackend: async id => {
      const result = id === 'llama-cpp' ? await api.models.startLlamaCpp() : await api.models.startKoboldCpp();
      if (result.state !== 'running') throw new Error('Local runtime did not start.');
    },
    inspectAsset: id => api.managedMediaAssets.status(id),
    installAsset: async (id, resumeId) => {
      const token = crypto.randomUUID(); assetTokens.set(id, token);
      try { return await api.managedMediaAssets.install(resumeId, id, token, true); }
      finally { assetTokens.delete(id); }
    },
    registerAsset: id => api.managedMediaAssets.registerModel(id, 'companion'),
  };
  let userCancelled = false, activeQueueToken = null;
  const stop = () => {
    if (!controller) return;
    userCancelled = true;
    controller.abort();
    if (activeQueueToken) void api.initialSetup.releaseQueue(activeQueueToken, true).catch(() => {});
    if (backendToken) void api.initialSetup.cancelBackend(backendToken).catch(() => {});
    if (activeTextModel) void api.textModels.cancel().catch(() => {});
    for (const token of assetTokens.values()) void api.managedMediaAssets.cancel(token).catch(() => {});
    progressLabel.textContent = translate('setup_stopping');
  };
  const addJobView = (key, name) => {
    const row = element('div'); row.className = 'setup-job-row';
    appendText(row, 'strong', name);
    const status = appendText(row, 'span', translate('setup_state_waiting'));
    const meter = element('progress'); meter.hidden = true; meter.setAttribute('aria-label', name);
    row.append(meter); progressList.append(row); jobViews.set(key, { status, meter });
  };
  const updateJob = (key, state, p) => {
    const view = jobViews.get(key); if (!view) return;
    const phase = p?.phase === 'verification' || p?.phase === 'extraction' ? translate('setup_phase_' + p.phase) : null;
    view.status.textContent = phase ?? (p ? stateText('busy', { progress: p }) + (progressText(p) ? ' · ' + progressText(p) : '')
      : translate('setup_state_' + state));
    view.meter.hidden = state !== 'running' || Boolean(phase);
    if (Number.isFinite(p?.total) && p.total > 0 && Number.isFinite(p.bytes)) {
      view.meter.max = p.total; view.meter.value = Math.min(p.total, Math.max(0, p.bytes));
    } else view.meter.removeAttribute('value');
  };
  const startSetup = async () => {
    if (controller) { progress.hidden = false; return; }
    if (inspection) await inspection;
    await showPreview(true);
    if (!plan || controller) return;
    const chosenPlan = plan;
    const requiredIndex = requiredSetupModelIndex(curatedTextModels);
    const orderedModels = [chosenPlan.models.find(m => m.index === requiredIndex) ?? { index: requiredIndex },
      ...chosenPlan.models.filter(m => m.index !== requiredIndex)];
    const queueItems = [
      ...[...requiredSetupLibraries, ...chosenPlan.libraries.filter(l => !requiredSetupLibraries.some(r => r.backend === l.backend))]
        .map(l => ({ type: 'library', value: l.backend, job: 'library:' + l.backend })),
      ...orderedModels.flatMap((m, index) => Number.isSafeInteger(m.index)
        ? [{ type: 'model', value: m.index, select: chosenPlan.configureModel && index === 0, job: 'model:' + index }] : []),
      ...chosenPlan.assets.map(id => ({ type: 'asset', value: id, job: 'asset:' + id })),
    ];
    let queueToken;
    try { queueToken = await api.initialSetup.stageQueue?.(queueItems); }
    catch { show('setup_failed'); return; }
    activeQueueToken = queueToken ?? null;
    const finishedJobs = [];
    jobViews.clear(); progressList.replaceChildren();
    for (const library of chosenPlan.libraries) if (library.state !== 'installed') addJobView('library:' + library.backend, library.name);
    chosenPlan.models.forEach((model, index) => { if (model.state !== 'installed') addJobView('model:' + index, model.name); });
    for (const id of chosenPlan.assets) if (describeSetupAsset(id, observations[id]) !== 'installed') addJobView('asset:' + id, assetName(id));
    progress.hidden = false; progressLabel.textContent = translate('setup_step_asset');
    failures = []; userCancelled = false; controller = new AbortController(); sync(); renderStates();
    let completed = false;
    try {
      failures = await runSetupSelection(chosenPlan, ports, { signal: controller.signal, onJob: (key, state, p) => {
        updateJob(key, state, p);
        if (queueToken && state === 'complete') finishedJobs.push(api.initialSetup.finishQueueJob(queueToken, key).catch(() => {}));
      }, onStep: name => {
        progress.hidden = false;
        progressLabel.textContent = translate('setup_step_' + (name.startsWith('asset:') ? 'asset'
          : name.startsWith('text-model:') ? 'text-model' : name));
      } });
      completed = failures.length === 0;
      for (const failure of failures) {
        if (failure.kind !== 'asset') continue;
        const view = jobViews.get('asset:' + failure.id);
        if (!view) continue;
        const code = typeof failure.code === 'string' && /^[A-Z0-9_]{1,64}$/u.test(failure.code) ? failure.code : null;
        if (code) view.status.textContent = translate('setup_state_failed') + ' · ' + code;
      }
      show(completed ? 'setup_complete' : 'setup_failed');
    } catch { show(controller.signal.aborted ? 'setup_cancelled' : 'setup_failed'); }
    finally {
      await Promise.allSettled(finishedJobs);
      if (queueToken && !disposed) await api.initialSetup.releaseQueue(queueToken, userCancelled).catch(() => {});
      activeQueueToken = null;
      try { await onConfigured('items'); } catch {}
      progressLabel.textContent = translate(controller.signal.aborted ? 'setup_cancelled' : completed ? 'setup_complete' : 'setup_failed');
      for (const [key, view] of jobViews) if (!view.meter.hidden || view.status.textContent === translate('setup_state_waiting')) {
        updateJob(key, controller.signal.aborted ? 'cancelled' : 'failed');
      }
      controller = null; activeTextModel = null; plan = null;
      for (const library of chosenPlan.libraries) dirty.add('backend:' + library.backend);
      for (const id of chosenPlan.assets) dirty.add('asset:' + id);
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
      dirty.add('asset:' + p.assetId);
      const previous = observations[p.assetId];
      observations[p.assetId] = { ...previous, busy: false, progress: null,
        ...(p.phase === 'complete' ? { installed: true } : {}) };
      for (const view of rowViews.values()) {
        if (assetIds(view.item).includes(p.assetId)) queueView(view, itemState(view.item), observationFor(view.item));
      }
      if (!controller) { invalidate(); void refreshStatuses(); }
    }
    if (controller) updateJob('asset:' + p.assetId, p.phase === 'complete' ? 'running' : p.phase === 'failed' ? 'failed' : 'running', p.phase === 'complete' || p.phase === 'failed' ? undefined : p);
  });
  const textProgressDispose = api.textModels.onProgress?.(p => {
    if (!controller || !activeTextModel) return;
    const model = activeTextModel;
    const index = plan?.models.indexOf(model);
    if (index >= 0) updateJob('model:' + index, 'running', { phase: 'acquisition', bytes: p.received, total: p.total });
    const view = model && rowViews.get(model.key);
    if (view) {
      queueView(view, 'busy', { progress: { phase: 'acquisition', bytes: p.received, total: p.total } });
    }
  });
  let visibility;
  const featuresTab = document.querySelector('#settings-tab-features');
  const openFeatures = () => { if (!inspection && !controller) void refreshStatuses(); };
  featuresTab?.addEventListener('click', openFeatures);
  const snapshot = inspectionCache.snapshot();
  items = Array.isArray(snapshot) ? [...snapshot.filter(item => ['connection', 'model'].includes(item.kind)), ...featureItems, ...assetItems] : initialItems;
  if (Array.isArray(snapshot)) inventoryPending = false;
  for (const asset of allAssets) {
    const cached = inspectionCache.read('status', 'asset:' + asset.id);
    if (cached) observations[asset.id] = cached.value;
  }
  for (const item of items.filter(required)) selected.add(item.key);
  renderRows();
  if (typeof IntersectionObserver === 'function') {
    visibility = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting) && !inspection && !controller) void refreshStatuses();
    });
    const panel = document.querySelector('#initial-setup'); if (panel) visibility.observe(panel);
  } else void refreshStatuses();
  selectAll.addEventListener('change', changeAll); refresh.addEventListener('click', manualRefresh);
  launch.addEventListener('change', invalidate); preview.addEventListener('click', showPreview);
  start.addEventListener('click', startSetup); cancel.addEventListener('click', stop);
  sync();
  return { dispose() {
    disposed = true; inspectionLifetime.abort(); controller?.abort(); visibility?.disconnect(); progressDispose?.(); textProgressDispose?.();
    featuresTab?.removeEventListener('click', openFeatures);
    if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    pendingViews.clear();
    selectAll.removeEventListener('change', changeAll); refresh.removeEventListener('click', manualRefresh);
    launch.removeEventListener('change', invalidate); preview.removeEventListener('click', showPreview);
    start.removeEventListener('click', startSetup); cancel.removeEventListener('click', stop);
  } };
}
