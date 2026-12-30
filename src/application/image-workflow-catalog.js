import { inspectImageWorkflow, isWorkflowId } from '../domain/image-workflow-catalog.js';
import { imageLoras } from '../domain/comfy-image-workflow.js';

export function createImageWorkflowCatalog({ store, createId, now, hasModel, inspectModel = async () => 'unknown', inspectAsset = async () => 'unknown' }) {
  if (![store?.read, store?.save, createId, now, hasModel, inspectModel, inspectAsset].every(port => typeof port === 'function')) throw new TypeError('Workflow catalog ports required.');
  let chain = Promise.resolve();
  const serial = operation => { const result = chain.then(operation); chain = result.catch(() => {}); return result; };
  const clone = value => structuredClone(value);
  async function list() { return clone((await store.read()).entries); }
  function validate(input) {
    if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.length > 80
        || !/^[a-z][a-z0-9-]{0,63}$/u.test(input.modelId ?? '') || typeof input.automatic !== 'boolean'
        || typeof input.graph !== 'object' || JSON.stringify(input.graph).length > 64000) throw new TypeError('Invalid workflow definition.');
    inspectImageWorkflow(input.graph);
  }
  return Object.freeze({
    list: () => serial(list),
    async inspect(input) {
      if (!input || typeof input.modelId !== 'string' || typeof input.graph !== 'object'
          || JSON.stringify(input.graph).length > 64000) return { supported: false, reason: 'invalid' };
      if (await hasModel(input.modelId) !== true) return { supported: false, reason: 'model' };
      try {
        const result = inspectImageWorkflow(input.graph);
        let asset;
        try { asset = await inspectModel(input.modelId); } catch { asset = 'unknown'; }
        if (!['available', 'acquisition_required', 'unavailable', 'unknown'].includes(asset)) throw new Error('Invalid model observation.');
        const assets = {};
        async function inspectAssetEntry(kind, value) {
          let status;
          try { status = await inspectAsset(kind, value.sha256); } catch { status = 'unknown'; }
          return { ...value, status: ['available', 'unavailable', 'unknown'].includes(status) ? status : 'unknown' };
        }
        for (const [kind, value] of Object.entries(result.assets)) {
          if (kind === 'loras') assets.loras = await Promise.all(value.map(item => inspectAssetEntry('lora', item)));
          else assets[kind] = await inspectAssetEntry(kind, value);
        }
        return { supported: true, mode: result.mode, asset, assets,
          inputs: ['prompt', 'negative', 'width', 'height', 'seed', 'steps', 'cfg', ...(result.mode === 'text' ? [] : ['reference', 'denoise']),
            ...Object.keys(result.assets)], output: 'png', sampling: result.sampling };
      } catch (error) {
        return error.code === 'WORKFLOW_UNSUPPORTED_NODES'
          ? { supported: false, reason: 'nodes', nodes: error.nodes } : { supported: false, reason: 'invalid' };
      }
    },
    save: (input, { id, version } = {}) => serial(async () => {
      validate(input);
      if (await hasModel(input.modelId) !== true) throw new Error('Unknown image model.');
      const state = await store.read(), entries = clone(state.entries);
      const existing = id ? entries.find(entry => entry.id === id) : null;
      if (id && (!isWorkflowId(id) || !existing || existing.versions.at(-1).version !== version)) {
        throw Object.assign(new Error('Workflow version changed.'), { code: 'WORKFLOW_CONFLICT' });
      }
      const mode = inspectImageWorkflow(input.graph).mode;
      if (input.automatic && entries.some(entry => entry.id !== id && entry.versions.at(-1).automatic
          && entry.versions.at(-1).modelId === input.modelId && inspectImageWorkflow(entry.versions.at(-1).graph).mode === mode)) {
        throw new Error('An automatic workflow already exists for this model and mode.');
      }
      const key = id ?? createId();
      if (!isWorkflowId(key) || (!id && entries.some(entry => entry.id === key))) throw new Error('Invalid workflow ID.');
      const record = { version: (existing?.versions.at(-1).version ?? 0) + 1, name: input.name.trim(), mode,
        modelId: input.modelId, automatic: input.automatic, graph: clone(input.graph), created: now() };
      if (existing) existing.versions.push(record);
      else entries.push({ id: key, versions: [record] });
      await store.save(entries, state.revision);
      return clone({ id: key, ...record });
    }),
    async resolve({ id, version, modelId, edit, lora, loras, control }) {
      if (version !== undefined && (!id || !Number.isSafeInteger(version) || version < 1)) throw new TypeError('Invalid workflow version.');
      const entries = await serial(list);
      const mode = edit?.mode ?? 'text';
      const requested = imageLoras({ lora, loras });
      const matchesAssets = assets => {
        const selected = assets.loras ?? (assets.lora ? [assets.lora] : []);
        return selected.length === requested.length && selected.every((item, index) => item.strength === requested[index].strength)
        && Boolean(assets.control) === Boolean(control)
        && (!control || ['strength', 'start', 'end'].every(key => assets.control[key] === control[key]));
      };
      const entry = id ? entries.find(item => item.id === id)
        : entries.find(item => item.versions.at(-1).automatic && item.versions.at(-1).modelId === modelId
          && (() => { const inspected = inspectImageWorkflow(item.versions.at(-1).graph);
            return inspected.mode === mode && matchesAssets(inspected.assets); })());
      if (!entry) { if (id) throw new Error('Unknown workflow.'); return null; }
      const current = version === undefined ? entry.versions.at(-1) : entry.versions.find(item => item.version === version);
      if (!current) throw new Error('Unknown workflow version.');
      if (current.modelId !== modelId) throw new Error('Workflow model mismatch.');
      const inspected = inspectImageWorkflow(current.graph);
      if (inspected.mode !== mode) throw new Error('Workflow mode mismatch.');
      if (!matchesAssets(inspected.assets)) throw new Error('Workflow assets mismatch.');
      return { id: entry.id, version: current.version, ...inspected };
    }
  });
}
