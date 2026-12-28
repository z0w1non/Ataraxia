import test from 'node:test';
import assert from 'node:assert/strict';
import { connectAudioGallery } from '../../src/electron/audio-gallery-ui.js';

test('音素材画面は登録・検索・お気に入り・再利用・取消を操作する', async () => {
  const names = ['list', 'kind', 'search', 'favorites', 'preview', 'details', 'status', 'load', 'import', 'play', 'export', 'revoke', 'favorite', 'mix'];
  const elements = new Map(names.map(name => [name, { value: '', listeners: new Map(), attributes: new Map(),
    addEventListener(event, fn) { this.listeners.set(event, fn); }, removeEventListener(event) { this.listeners.delete(event); },
    setAttribute(key, value) { this.attributes.set(key, value); }, removeAttribute(key) { this.attributes.delete(key); },
    replaceChildren(...items) { this.value = items[0]?.value ?? ''; }, pause() {}, load() {} }]));
  const e = name => elements.get(name);
  const record = { kind: 'audio', id: 'sample', sha256: 'a'.repeat(64), created: 'today', favorite: false,
    metadata: { label: 'Synthetic', kind: 'music', source: 'imported', modelId: '', version: '', prompt: '', settings: {}, parents: [] } };
  let mixed;
  const api = { import: async () => record, favorite: async (_ref, value) => value, preview: async () => 'data:audio/wav;base64,AA==',
    revoke: async () => true, export: async () => 'sample.wav', list: async () => [] };
  const ui = connectAudioGallery({ document: { querySelector: key => e(key.replace('#audio-gallery-', '')), createElement: () => ({}) },
    api, format: key => key, addToMix: async ref => { mixed = ref; } });
  await e('import').listeners.get('click')();
  await e('favorite').listeners.get('click')();
  assert.equal(e('favorite').attributes.get('aria-pressed'), 'true');
  e('search').value = 'missing'; e('search').listeners.get('input')();
  assert.equal(e('list').value, '');
  e('search').value = ''; e('search').listeners.get('input')();
  await e('play').listeners.get('click')(); assert.match(e('preview').src, /^data:audio/u);
  await e('mix').listeners.get('click')(); assert.equal(mixed.id, record.id);
  await e('revoke').listeners.get('click')(); assert.equal(e('list').value, '');
  ui.dispose(); assert.equal([...elements.values()].reduce((n, item) => n + item.listeners.size, 0), 0);
});
