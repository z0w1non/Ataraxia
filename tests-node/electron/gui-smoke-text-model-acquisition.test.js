import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectTextModelAcquisition } from '../../src/electron/gui-smoke-text-model-acquisition.js';
import { inspectMediaModelAcquisition } from '../../src/electron/gui-smoke-media-model-acquisition.js';

test('メディアモデルのスモークは取得を開始せず選択と確認の状態を復元する', async () => {
  const controls = new Map(['select', 'preview', 'details', 'install', 'cancel', 'register'].map(id => [id, {
    value: '', disabled: true, textContent: '', dispatchEvent() {}, checkVisibility: () => true
  }]));
  const select = controls.get('select');
  select.value = 'sdxl-base-1'; select.options = ['sdxl-base-1', 'birefnet', 'controlnet-openpose-sdxl', 'ltxv-2b-098-fp8',
    'ltx-23-distilled-fp8', 't5xxl-fp16', 'gemma-3-12b-fp4', 'kobold-whisper-small-q5', 'nomic-embed-text-v15-q8',
    'realesrgan-x4plus', 'anime-face-detector', 'face-yolov8m', 'pixel-art-xl',
    'wan22-ti2v-5b', 'wan22-umt5-fp8', 'wan22-vae'].map(value => ({ value }));
  let previews = 0;
  controls.get('preview').click = () => {
    previews++; controls.get('install').disabled = false; controls.get('details').textContent = 'SHA-256 whisper';
  };
  select.dispatchEvent = () => { controls.get('install').disabled = true; controls.get('details').textContent = ''; };
  const previous = globalThis.document;
  globalThis.document = { querySelector: key => controls.get(key.replace('#media-model-acquisition-', '')) };
  try {
    assert.equal((await inspectMediaModelAcquisition(async predicate => predicate())).passed, true);
    assert.equal(previews, 2); assert.equal(select.value, 'sdxl-base-1');
  } finally { globalThis.document = previous; }
});

test('取得画面のスモークは候補を確認して絞り込みを復元し取得を開始しない', async () => {
  const controls = new Map(['purpose', 'family', 'capacity', 'distribution', 'gpu', 'gpu-fit', 'catalog', 'install', 'catalog-preview',
    'details', 'cancel', 'recommend', 'resources', 'estimate'].map(id => [id, { value: '', options: [1, 2], disabled: true, checkVisibility: () => true,
    dispatchEvent() {}, click() {} }]));
  const stack = { classList: { contains: name => name === 'ui-stack' } };
  for (const [index, id] of ['distribution', 'family', 'capacity', 'catalog'].entries()) {
    const top = index * 40;
    const field = { parentElement: stack, getBoundingClientRect: () => ({ top, bottom: top + 30 }),
      querySelector: () => ({ getBoundingClientRect: () => ({ bottom: top + 10 }) }) };
    controls.get(id).closest = () => field;
    controls.get(id).getBoundingClientRect = () => ({ top: top + 12 });
  }
  let previews = 0, installs = 0;
  controls.get('install').click = () => { installs++; };
  controls.get('recommend').click = () => {
    controls.get('resources').textContent = 'RAM 8 GiB'; controls.get('estimate').textContent = '2 GiB';
  };
  controls.get('catalog-preview').click = () => {
    previews++; controls.get('install').disabled = false; controls.get('details').textContent = 'SHA-256';
  };
  controls.get('capacity').dispatchEvent = () => { controls.get('install').disabled = true; };
  const previous = globalThis.document;
  globalThis.document = { querySelector: selector => selector.startsWith('#text-model-')
    ? controls.get(selector.slice('#text-model-'.length)) : { click() {} } };
  try {
    assert.equal((await inspectTextModelAcquisition(async predicate => predicate())).passed, true);
    assert.equal(previews, 1); assert.equal(installs, 0);
    assert.equal(controls.get('purpose').value, '');
  } finally { globalThis.document = previous; }
});
