import { createComfyImageWorkflow } from '../domain/comfy-image-workflow.js';

export function connectImageWorkflowCatalog({ document, api, format }) {
  const form = document.querySelector('#image-workflow-form');
  const selection = document.querySelector('#generated-image-workflow');
  const name = document.querySelector('#image-workflow-name');
  const graph = document.querySelector('#image-workflow-graph');
  const automatic = document.querySelector('#image-workflow-automatic');
  const template = document.querySelector('#image-workflow-template');
  const importButton = document.querySelector('#image-workflow-import');
  const inspect = document.querySelector('#image-workflow-inspect');
  const save = document.querySelector('#image-workflow-save');
  const version = document.querySelector('#image-workflow-version');
  const history = document.querySelector('#image-workflow-history');
  const duplicate = document.querySelector('#image-workflow-duplicate');
  const refresh = document.querySelector('#image-workflow-refresh');
  const status = document.querySelector('#image-workflow-status');
  const model = document.querySelector('#generated-image-model');
  const edit = document.querySelector('#generated-image-edit');
  if (![form, selection, name, graph, automatic, template, importButton, inspect, save, version, history, duplicate, refresh, status, model, edit].every(Boolean)
      || !['list', 'save', 'inspect', 'loadFile'].every(key => typeof api?.[key] === 'function')) throw new TypeError('Workflow controls required.');
  let entries = [], busy = false, disposed = false;
  const current = () => entries.find(entry => entry.id === selection.value);
  const selectedVersion = () => current()?.versions.find(item => String(item.version) === history.value) ?? current()?.versions.at(-1);
  const show = key => { if (!disposed) status.textContent = format(key); };
  function controls() {
    for (const item of [selection, name, graph, automatic, template, importButton, inspect, save, refresh]) item.disabled = busy;
    version.disabled = duplicate.disabled = busy || !current();
    history.disabled = busy || !current();
  }
  function option(value, label) {
    const item = document.createElement('option'); item.value = value; item.textContent = label; return item;
  }
  async function load(selected = selection.value || 'auto') {
    entries = await api.list();
    if (disposed) return;
    selection.replaceChildren(option('auto', format('gui_image_workflow_auto')), option('standard', format('gui_image_workflow_standard')),
      ...entries.map(entry => {
        const item = entry.versions.at(-1), mode = item.mode ?? 'text';
        return option(entry.id, item.name + ' / v' + item.version + ' / ' + format('gui_image_edit_' + (mode === 'text' ? 'none' : mode)));
      }));
    selection.value = entries.some(entry => entry.id === selected) ? selected : selected === 'standard' ? 'standard' : 'auto';
    controls();
  }
  function select() {
    const versions = current()?.versions ?? [];
    history.replaceChildren(...[...versions].reverse().map(item => option(String(item.version), 'v' + item.version)));
    history.value = versions.length ? String(versions.at(-1).version) : '';
    showVersion();
  }
  function showVersion() {
    const item = selectedVersion();
    if (item) {
      name.value = item.name; graph.value = JSON.stringify(item.graph, null, 2); automatic.checked = item.automatic; model.value = item.modelId;
      edit.value = item.mode && item.mode !== 'text' ? item.mode : 'none';
    }
    controls();
  }
  async function run(operation) {
    if (busy) return;
    busy = true; controls();
    try { await operation(); } catch (error) { show(error?.code === 'WORKFLOW_UNSUPPORTED_NODES' ? 'gui_image_workflow_unsupported' : 'gui_image_workflow_failed'); }
    finally { busy = false; if (!disposed) controls(); }
  }
  const onInspect = () => run(async () => {
    const result = await api.inspect({ modelId: model.value, graph: JSON.parse(graph.value) });
    if (result.supported) {
      const key = result.asset === 'acquisition_required' ? 'gui_image_workflow_asset_acquisition'
        : result.asset === 'unavailable' ? 'gui_image_workflow_asset_unavailable'
          : result.asset === 'unknown' ? 'gui_image_workflow_asset_unknown' : 'gui_image_workflow_valid';
      const details = Object.entries(result.assets ?? {}).flatMap(([kind, asset]) => (Array.isArray(asset) ? asset : [asset]).map(entry => {
        const label = format(kind === 'lora' || kind === 'loras' ? 'gui_media_catalog_kind_lora' : 'gui_media_catalog_kind_controlnet');
        const state = format(entry.status === 'available' ? 'gui_image_workflow_valid'
          : entry.status === 'unavailable' ? 'gui_image_workflow_asset_unavailable' : 'gui_image_workflow_asset_unknown');
        return label + ' / ' + entry.sha256 + ' / ' + state;
      }));
      if (!disposed) status.textContent = [format(key), ...details].join('\n');
    }
    else if (result.reason === 'nodes') {
      if (!disposed) status.textContent = format('gui_image_workflow_missing', result.nodes.join(', '));
    } else show(result.reason === 'model' ? 'gui_image_workflow_model_missing' : 'gui_image_workflow_failed');
  });
  const onTemplate = () => {
    const mode = edit.value;
    const editOptions = mode === 'region' ? { mode, denoise: 0.8, region: { x: 0, y: 0, width: 64, height: 64 } }
      : mode === 'outpaint' ? { mode, denoise: 1, padding: { left: 64, top: 0, right: 0, bottom: 0 } }
        : mode === 'reference' ? { mode, denoise: 0.8 } : undefined;
    graph.value = JSON.stringify(createComfyImageWorkflow({ prompt: 'Example', negative: '', width: 768, height: 768,
      seed: 1, steps: 20, cfg: 6, edit: editOptions }, { checkpoint: 'model.safetensors', outputPrefix: 'ataraxia-1234567890123456',
      referenceName: 'ataraxia-input-12345678-1234-4234-8234-123456789abc.png' }), null, 2);
    show('gui_image_workflow_template_ready');
  };
  const onImport = () => run(async () => {
    const imported = await api.loadFile();
    if (!imported || disposed) return;
    selection.value = 'auto'; select();
    name.value = ''; automatic.checked = false;
    graph.value = JSON.stringify(imported.graph, null, 2);
    edit.value = imported.mode === 'text' ? 'none' : imported.mode;
    show('gui_image_workflow_imported');
  });
  const persist = mode => run(async () => {
    const item = selectedVersion();
    const input = { name: mode === 'duplicate' ? (name.value.slice(0, 75) + ' copy') : name.value, modelId: model.value,
      automatic: mode === 'duplicate' ? false : automatic.checked, graph: JSON.parse(graph.value) };
    const result = await api.save(input, mode === 'version' && item ? { id: current().id, version: current().versions.at(-1).version } : undefined);
    await load(result.id); select(); show('gui_image_workflow_saved');
  });
  const onSave = () => persist('new'), onVersion = () => persist('version');
  const onDuplicate = () => persist('duplicate'), onRefresh = () => run(() => load());
  const preventSubmit = event => event.preventDefault();
  form.addEventListener('submit', preventSubmit);
  selection.addEventListener('change', select);
  history.addEventListener('change', showVersion);
  inspect.addEventListener('click', onInspect);
  template.addEventListener('click', onTemplate); save.addEventListener('click', onSave);
  importButton.addEventListener('click', onImport);
  version.addEventListener('click', onVersion); duplicate.addEventListener('click', onDuplicate);
  refresh.addEventListener('click', onRefresh);
  void run(() => load());
  return { dispose() {
    disposed = true; form.removeEventListener('submit', preventSubmit); selection.removeEventListener('change', select); template.removeEventListener('click', onTemplate);
    history.removeEventListener('change', showVersion);
    importButton.removeEventListener('click', onImport);
    inspect.removeEventListener('click', onInspect); save.removeEventListener('click', onSave); version.removeEventListener('click', onVersion);
    duplicate.removeEventListener('click', onDuplicate); refresh.removeEventListener('click', onRefresh);
  } };
}
