import { connectImageWorkflowCatalog } from '../../src/electron/image-workflow-ui.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { connectGeneratedImages, getImageJobTiming, getImageJobFailureKey } from '../../src/electron/generated-images-ui.js';

test('画像ジョブの経過時間と推定残り時間は観測できる場合だけ表示する', () => {
  const started = '2026-01-01T00:00:00.000Z', now = Date.parse(started) + 10000;
  assert.deepEqual(getImageJobTiming({ started, status: 'running', progress: 25 }, now), { elapsed: 10, remaining: 30 });
  assert.deepEqual(getImageJobTiming({ started, status: 'running' }, now), { elapsed: 10, remaining: null });
  assert.deepEqual(getImageJobTiming({ started, status: 'completed', updated: new Date(now).toISOString() }, now), { elapsed: 10, remaining: null });
  assert.equal(getImageJobTiming({ status: 'queued' }, now), null);
  assert.equal(getImageJobFailureKey('MEDIA_CAPACITY_UNAVAILABLE'), 'gui_generated_failure_capacity');
  assert.equal(getImageJobFailureKey('MEDIA_RESOURCE_BUSY'), 'gui_generated_failure_busy');
  assert.equal(getImageJobFailureKey('MEDIA_DEVICE_BUSY'), 'gui_generated_failure_capacity');
  assert.equal(getImageJobFailureKey('MEDIA_CONVERSATION_PRIORITY'), 'gui_generated_failure_conversation_priority');
  assert.equal(getImageJobFailureKey('unexpected detail'), 'gui_generated_failure_unknown');
  assert.equal(getImageJobFailureKey('__proto__'), 'gui_generated_failure_unknown');
});

test('画像画面は条件を明示して生成し、保存済み条件を再利用できる', async () => {
  const names = ['compare', 'quality', 'quality-attempts', 'quality-seconds', 'quality-resources', 'form', 'model', 'workflow', 'prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed', 'count', 'priority', 'series', 'series-denoise', 'postprocess-background', 'postprocess-background-method', 'postprocess-upscale', 'upscale-model', 'upscale-scale', 'upscale', 'background-color', 'background-tolerance', 'background-remove', 'background-birefnet', 'queue', 'lora', 'lora-strength',
    'detailer', 'detailer-confidence', 'detailer-denoise', 'control', 'control-image', 'control-strength', 'control-start', 'control-end',
    'edit', 'denoise', 'region', 'padding', 'generate', 'cancel', 'refresh', 'import', 'search', 'favorites', 'favorite', 'thumbnails', 'job-timing', 'list', 'preview', 'export', 'reuse', 'attach', 'status', 'jobs', 'retry-job', 'cancel-job'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...children) { this.value = children[0]?.value ?? ''; },
    removeAttribute() {}, setAttribute() {}, append() {}, reportValidity: () => true }]));
  const e = name => elements.get(name);
  e('count').value = '3';
  const record = { id: 'image-id', created: 'today', modelId: 'sample', prompt: 'saved', negative: '',
    width: 64, height: 64, steps: 2, cfg: 5, seed: 3 };
  let submitted, attached, saved = [record];
  const imported = { id: 'reference-id', source: 'imported', created: 'today' };
  const ui = connectGeneratedImages({ document: { querySelector: key => e(key.replace('#generated-image-', '')),
    createElement: () => ({}) }, format: key => key, attachToConversation: async id => { attached = id; },
    models: { list: async () => [{ id: 'sample', label: 'Sample', version: '1' },
      { id: 'upscaler', label: 'Upscaler', version: '1', capabilities: ['image-upscale'] }] },
    api: { list: async () => saved, preview: async id => ({ metadata: saved.find(item => item.id === id) ?? record, data: 'data:image/png;base64,AA==' }),
      compare: async id => { submitted = id; return { cancelled: false, result: { outcome: 'pass', evidence: 'same style' } }; },
      quality: async input => { submitted = input; return { cancelled: false, result: { status: 'pass',
        best: { artifact: { metadata: record }, evaluation: { checks: { semantic: { evidence: 'synthetic' } } } } } }; },
      generate: async input => { submitted = input; return { cancelled: false, result: record }; },
      enqueue: async input => { submitted = input; return { cancelled: false, result: { id: 'job' } }; },
      upscale: async input => { submitted = input; return { cancelled: true }; },
      removeBackground: async input => { submitted = input; return { cancelled: true }; },
      cancel: async () => true, export: async () => true, jobs: async () => [],
      retry: async () => ({}), cancelJob: async () => {}, thumbnail: async () => 'data:image/png;base64,AA==', setFavorite: async (id, favorite) => {
        saved = saved.map(item => item.id === id ? { ...item, favorite } : item);
      }, importReference: async () => {
        saved = [...saved, imported]; return { cancelled: false, result: imported };
      } } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(e('attach').disabled, false);
  await e('attach').listeners.get('click')();
  assert.equal(attached, record.id);
  e('upscale-model').value = 'upscaler'; e('upscale-scale').value = '2';
  e('upscale-model').listeners.get('change')();
  await e('upscale').listeners.get('click')();
  assert.deepEqual(submitted, { imageId: record.id, modelId: 'upscaler', scale: 2 });
  e('background-color').value = '#ffffff'; e('background-tolerance').value = '20';
  await e('background-remove').listeners.get('click')();
  assert.deepEqual(submitted, { imageId: record.id, color: '#ffffff', tolerance: 20 });
  await e('background-birefnet').listeners.get('click')();
  assert.deepEqual(submitted, { imageId: record.id, method: 'birefnet' });
  e('count').value = '1'; e('postprocess-background').checked = true; e('postprocess-upscale').checked = true;
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.postprocess, { background: { color: '#ffffff', tolerance: 20 }, upscale: { modelId: 'upscaler', scale: 2 } });
  e('postprocess-background-method').value = 'birefnet';
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.postprocess.background, { method: 'birefnet' });
  e('postprocess-background').checked = e('postprocess-upscale').checked = false;
  e('quality-attempts').value = '2'; e('quality-seconds').value = '30';
  await e('quality').listeners.get('click')();
  assert.deepEqual(submitted.policy, { maxAttempts: 2, maxElapsedMs: 30000 });
  e('quality-resources').value = '1000000';
  await e('quality').listeners.get('click')();
  assert.deepEqual(submitted.policy, { maxAttempts: 2, maxElapsedMs: 30000, maxResourceUnits: 1000000 });
  assert.equal(e('status').textContent, 'gui_image_quality_pass / synthetic');
  e('reuse').listeners.get('click')();
  assert.equal(e('prompt').value, 'saved');
  const sceneRequest = ui.sceneRequest('scene');
  assert.equal(sceneRequest.prompt, 'scene'); assert.equal(sceneRequest.parentId, null); assert.equal(sceneRequest.count, 1);
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(submitted.parentId, null); assert.equal(submitted.width, 64); assert.equal(submitted.count, 1);
  e('priority').value = '12';
  assert.equal(e('preview').hidden, false);
  e('lora').value = 'sample-lora'; e('lora-strength').value = '0.7';
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.loras, [{ id: 'sample-lora', strength: 0.7 }]);
  assert.equal(submitted.priority, 12);
  await e('queue').listeners.get('click')();
  assert.equal(submitted.priority, 12);
  e('count').value = '3'; e('series').checked = true; e('series-denoise').value = '0.35';
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(submitted.seriesDenoise, 0.35);
  e('series').checked = false;
  e('control').value = 'control-model'; e('control-image').value = '12345678-1234-4234-8234-123456789abc';
  e('control-strength').value = '0.8'; e('control-start').value = '0'; e('control-end').value = '0.9';
  assert.throws(() => ui.sceneRequest('scene'));
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.control, { id: 'control-model', imageId: '12345678-1234-4234-8234-123456789abc', strength: 0.8, start: 0, end: 0.9 });
  e('edit').value = 'region'; e('denoise').value = '0.5'; e('region').value = '8,8,16,16';
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.edit, { mode: 'region', denoise: 0.5, region: { x: 8, y: 8, width: 16, height: 16 } });
  assert.equal(submitted.parentId, record.id);
  e('edit').value = 'outpaint'; e('padding').value = '8,0,8,0';
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.edit.padding, { left: 8, top: 0, right: 8, bottom: 0 });
  const workflowId = '12345678-1234-4234-8234-123456789abc';
  saved = [record, { ...record, id: 'edited', parentId: record.id, workflow: { id: workflowId, version: 2 },
    edit: { mode: 'reference', denoise: 0.6 } }];
  await e('refresh').listeners.get('click')();
  e('list').value = 'edited'; await e('list').listeners.get('change')();
  assert.equal(e('compare').disabled, false);
  await e('compare').listeners.get('click')();
  assert.equal(submitted, 'edited');
  assert.equal(e('status').textContent, 'gui_generated_image_compared / pass / same style');
  e('list').value = 'edited'; e('reuse').listeners.get('click')();
  assert.equal(e('list').value, record.id);
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(submitted.workflowId, workflowId); assert.equal(submitted.workflowVersion, 2);
  assert.equal(submitted.parentId, record.id); assert.equal(submitted.edit.mode, 'reference');
  e('workflow').value = 'standard'; e('workflow').listeners.get('change')();
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.equal(submitted.workflowId, 'standard'); assert.equal(submitted.workflowVersion, undefined);
  await e('import').listeners.get('click')();
  assert.equal(e('list').value, imported.id); assert.equal(e('reuse').disabled, true);
  await e('favorite').listeners.get('click')();
  assert.equal(saved.find(item => item.id === imported.id).favorite, true);
  saved = saved.map(item => item.id === imported.id ? { ...item, embeddedGenerationInfo: {
    basic: { prompt: '外部の風景', negative: 'ぼけ', width: 64, height: 64, steps: 12, cfg: 5, seed: 42,
      sampling: { sampler: 'euler', scheduler: 'karras' } },
  } } : item);
  await e('refresh').listeners.get('click')();
  e('list').value = imported.id; await e('list').listeners.get('change')();
  e('reuse').listeners.get('click')();
  assert.equal(e('prompt').value, '外部の風景');
  await e('form').listeners.get('submit')({ preventDefault() {} });
  assert.deepEqual(submitted.sampling, { sampler: 'euler', scheduler: 'karras' });
  e('favorites').checked = true; await e('favorites').listeners.get('change')();
  assert.equal(e('list').value, imported.id);
  e('search').value = 'no match'; await e('search').listeners.get('input')();
  assert.equal(e('list').value, '');
  ui.dispose(); assert.equal(e('form').listeners.size, 0);
});

test('再表示した画像画面は実行中ジョブを一括監視し、読取失敗後も完了を通知する', async () => {
  const names = ['compare', 'form', 'model', 'workflow', 'prompt', 'negative', 'width', 'height', 'steps', 'cfg', 'seed', 'count', 'priority', 'series', 'series-denoise', 'postprocess-background', 'postprocess-background-method', 'postprocess-upscale', 'upscale-model', 'upscale-scale', 'upscale', 'background-color', 'background-tolerance', 'background-remove', 'background-birefnet', 'queue', 'lora', 'lora-strength',
    'detailer', 'detailer-confidence', 'detailer-denoise', 'control', 'control-image', 'control-strength', 'control-start', 'control-end', 'edit', 'denoise', 'region', 'padding', 'generate', 'cancel', 'refresh', 'import', 'search', 'favorites', 'favorite', 'thumbnails', 'job-timing', 'list', 'preview', 'export', 'reuse', 'attach', 'status', 'jobs', 'retry-job', 'cancel-job'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...children) { this.value = children[0]?.value ?? ''; },
    removeAttribute() {}, setAttribute() {}, append() {} }]));
  const timers = new Map(); let nextTimer = 0, reads = 0;
  const record = { id: 'image', created: 'now', prompt: 'synthetic' };
  const ui = connectGeneratedImages({
    document: { querySelector: key => elements.get(key.replace('#generated-image-', '')), createElement: () => ({}) },
    models: { list: async () => [] }, format: key => key,
    schedulePoll: fn => { const id = ++nextTimer; timers.set(id, fn); return id; },
    cancelPoll: id => timers.delete(id),
    api: { list: async () => [record], preview: async () => ({ metadata: record, data: 'data:image/png;base64,AA==' }),
      generate() {}, enqueue() {}, cancel() {}, export() {}, retry() {}, cancelJob() {}, importReference() {}, setFavorite() {}, thumbnail: async () => '',
      jobs: async () => {
        reads++;
        if (reads === 2) throw new Error('temporary');
        return reads === 1 ? [{ id: 'a', status: 'running' }, { id: 'b', status: 'queued' }]
          : [{ id: 'a', status: 'completed', result: record }, { id: 'b', status: 'completed', result: record }];
      } }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(timers.size, 1);
  const poll = async () => { const [id, fn] = [...timers][0]; timers.delete(id); await fn(); };
  await poll(); assert.equal(timers.size, 1);
  await poll(); assert.equal(timers.size, 0);
  assert.equal(elements.get('status').textContent, 'gui_generated_image_complete');
  assert.equal(elements.get('list').value, 'image');
  ui.dispose();
});

test('画像工程の管理画面はひな形、版保存、複製を操作する', async () => {
  const ids = ['image-workflow-form', 'generated-image-workflow', 'image-workflow-name', 'image-workflow-graph',
    'image-workflow-automatic', 'image-workflow-inspect', 'image-workflow-template', 'image-workflow-import', 'image-workflow-save', 'image-workflow-version',
    'image-workflow-history', 'image-workflow-duplicate', 'image-workflow-refresh', 'image-workflow-status', 'generated-image-model', 'generated-image-edit'];
  const elements = new Map(ids.map(id => [id, { value: '', checked: false, listeners: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); },
    removeEventListener(event) { this.listeners.delete(event); },
    replaceChildren(...options) { this.value = options[0]?.value ?? ''; } }]));
  const element = id => elements.get(id);
  let entries = [], calls = [];
  let asset = 'available';
  let imported;
  const api = { loadFile: async () => imported, inspect: async () => ({ supported: true, asset }), list: async () => structuredClone(entries), save: async (input, options) => {
    calls.push({ input, options });
    const id = options?.id ?? '12345678-1234-4234-8234-123456789abc';
    const previous = options?.id ? entries[0].versions : [];
    entries = [{ id, versions: [...previous, { ...input, version: (options?.version ?? 0) + 1 }] }];
    return { id };
  } };
  const ui = connectImageWorkflowCatalog({ document: { querySelector: selector => element(selector.slice(1)),
    createElement: () => ({}) }, api, format: key => key });
  await new Promise(resolve => setImmediate(resolve));
  element('generated-image-model').value = 'sample'; element('image-workflow-name').value = 'Sample';
  element('image-workflow-template').listeners.get('click')();
  element('generated-image-edit').value = 'region';
  element('image-workflow-template').listeners.get('click')();
  assert.equal(JSON.parse(element('image-workflow-graph').value)['11'].class_type, 'MaskComposite');
  element('generated-image-edit').value = 'none';
  element('image-workflow-template').listeners.get('click')();
  await element('image-workflow-inspect').listeners.get('click')();
  assert.equal(element('image-workflow-status').textContent, 'gui_image_workflow_valid');
  asset = 'acquisition_required';
  await element('image-workflow-inspect').listeners.get('click')();
  assert.equal(element('image-workflow-status').textContent, 'gui_image_workflow_asset_acquisition');
  await element('image-workflow-save').listeners.get('click')();
  assert.equal(calls[0].input.modelId, 'sample');
  assert.equal(calls[0].input.graph['5'].class_type, 'KSampler');
  await element('image-workflow-version').listeners.get('click')();
  assert.equal(calls[1].options.version, 1);
  element('image-workflow-history').value = '1';
  element('image-workflow-history').listeners.get('change')();
  await element('image-workflow-version').listeners.get('click')();
  assert.equal(calls[2].options.version, 2);
  await element('image-workflow-duplicate').listeners.get('click')();
  assert.equal(calls[3].input.automatic, false);
  imported = { graph: { synthetic: true }, mode: 'region' };
  await element('image-workflow-import').listeners.get('click')();
  assert.deepEqual(JSON.parse(element('image-workflow-graph').value), imported.graph);
  assert.equal(element('generated-image-edit').value, 'region');
  assert.equal(element('image-workflow-name').value, '');
  assert.equal(element('image-workflow-status').textContent, 'gui_image_workflow_imported');
  assert.equal(calls.length, 4);
  ui.dispose(); assert.equal(element('image-workflow-save').listeners.size, 0);
});
