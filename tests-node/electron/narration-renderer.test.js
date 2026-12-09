import test from 'node:test';
import assert from 'node:assert/strict';
import { createChromiumNarrationAdapter } from '../../src/electron/narration-renderer.js';

test('Chromium narration adapter cancels active speech before speaking and supports stop', () => {
  const calls = [];
  class Utterance { constructor(text) { this.text = text; } }
  const adapter = createChromiumNarrationAdapter({
    synthesis: { cancel: () => calls.push('cancel'), speak: value => calls.push(value.text) }, Utterance
  });
  adapter.speak('回答です');
  adapter.stop();
  assert.deepEqual(calls, ['cancel', '回答です', 'cancel']);
});

test('Chromium narration adapter rejects unavailable speech APIs and empty text', () => {
  assert.throws(() => createChromiumNarrationAdapter({ synthesis: {}, Utterance: null }));
  const adapter = createChromiumNarrationAdapter({ synthesis: { cancel() {}, speak() {} }, Utterance: class {} });
  assert.throws(() => adapter.speak(' '));
});
