import test from 'node:test';
import assert from 'node:assert/strict';
import { connectAudioMixing } from '../../src/electron/audio-mixing-ui.js';

test('音声混合画面は素材未選択で保存を無効にし、破棄時に操作を解除する', () => {
  const listeners = new Set();
  const control = () => ({ disabled: false, addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn) });
  const elements = Object.fromEntries(['form', 'rows', 'select', 'cancel', 'submit', 'status', 'normalize']
    .map(key => ['#audio-mix-' + key, control()]));
  elements['#audio-mix-rows'].children = [];
  const ui = connectAudioMixing({ document: { querySelector: key => elements[key] }, api: {}, format: key => key });
  assert.equal(elements['#audio-mix-submit'].disabled, true);
  assert.equal(elements['#audio-mix-cancel'].disabled, true);
  ui.dispose(); assert.equal(listeners.size, 0);
});
