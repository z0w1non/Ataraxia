import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChromiumNarrationAdapter } from '../../src/electron/narration-renderer.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('読み上げ状態は開始待ち・再生・終了と古い終了イベントを区別する', async () => {
  const states = [];
  const utterances = [];
  const adapter = createChromiumNarrationAdapter({
    synthesis: { cancel() {}, speak: (utterance) => utterances.push(utterance) },
    Utterance: class { constructor(text) { this.text = text; } },
    onStateChange: (state) => states.push(state),
  });
  await adapter.speak('最初');
  await adapter.speak('次');
  utterances[0].onend();
  assert.equal(states.at(-1), 'speaking');
  utterances[1].onend();
  assert.deepEqual(states, ['starting', 'speaking', 'starting', 'speaking', 'idle']);
});

test('Chromium narration adapter cancels active speech before speaking and supports stop', async () => {
  const calls = [];
  class Utterance { constructor(text) { this.text = text; } }
  const adapter = createChromiumNarrationAdapter({
    synthesis: { cancel: () => calls.push('cancel'), speak: value => calls.push(value.text) }, Utterance
  });
  await adapter.speak('回答です');
  adapter.stop();
  assert.deepEqual(calls, ['cancel', '回答です', 'cancel']);
});

test('Chromium narration adapter rejects unavailable speech APIs and empty text', async () => {
  assert.throws(() => createChromiumNarrationAdapter({ synthesis: {}, Utterance: null }));
  const adapter = createChromiumNarrationAdapter({ synthesis: { cancel() {}, speak() {} }, Utterance: class {} });
  await assert.rejects(adapter.speak(' '), TypeError);
});

test('Chromium narration adapter rejects an environment with no available voices before starting speech', async () => {
  const calls = [];
  const adapter = createChromiumNarrationAdapter({
    synthesis: { getVoices: () => [], cancel: () => calls.push('cancel'), speak: () => calls.push('speak') },
    Utterance: class { constructor(text) { this.text = text; } }, voicesTimeoutMs: 10,
  });

  await assert.rejects(adapter.speak('回答です'), /音声/u);
  assert.deepEqual(calls, ['cancel']);
});

test('available Chromium voices are used and narration locale text is platform-neutral', async () => {
  const calls = [];
  const adapter = createChromiumNarrationAdapter({
    synthesis: { getVoices: () => [{ name: 'Test voice' }], cancel: () => calls.push('cancel'), speak: (value) => calls.push(value.text) },
    Utterance: class { constructor(text) { this.text = text; } },
  });
  await adapter.speak('Final answer');
  assert.deepEqual(calls, ['cancel', 'Final answer']);

  for (const locale of ['ja', 'en']) {
    const localeText = await readFile(path.join(repositoryRoot, 'locales', `${locale}.json`), 'utf8');
    const messages = JSON.parse(localeText.replace(/^\uFEFF/u, ''));
    assert.doesNotMatch(messages.gui_narration_started, /Windows/u);
    assert.doesNotMatch(messages.gui_narration_unavailable, /Windows/u);
  }
});

test('waits for asynchronously loaded Chromium voices before starting narration', async () => {
  const calls = [];
  const listeners = new Set();
  let voices = [];
  const synthesis = {
    getVoices: () => voices,
    addEventListener: (_name, listener) => listeners.add(listener),
    removeEventListener: (_name, listener) => listeners.delete(listener),
    cancel: () => calls.push('cancel'),
    speak: (utterance) => calls.push(utterance.text),
  };
  const adapter = createChromiumNarrationAdapter({ synthesis, Utterance: class { constructor(text) { this.text = text; } }, voicesTimeoutMs: 100 });
  const speaking = adapter.speak('Delayed voice');
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['cancel']);
  voices = [{ name: 'Late platform voice' }];
  for (const listener of listeners) listener(new Event('voiceschanged'));
  assert.equal(await speaking, true);
  assert.deepEqual(calls, ['cancel', 'Delayed voice']);
  assert.equal(listeners.size, 0);
});

test('stopping while Chromium voices load prevents pending narration from starting', async () => {
  const calls = [];
  const listeners = new Set();
  const synthesis = {
    getVoices: () => [],
    addEventListener: (_name, listener) => listeners.add(listener),
    removeEventListener: (_name, listener) => listeners.delete(listener),
    cancel: () => calls.push('cancel'),
    speak: (utterance) => calls.push(utterance.text),
  };
  const adapter = createChromiumNarrationAdapter({ synthesis, Utterance: class { constructor(text) { this.text = text; } }, voicesTimeoutMs: 100 });
  const speaking = adapter.speak('Must stay stopped');
  await new Promise((resolve) => setImmediate(resolve));
  adapter.stop();
  assert.equal(await speaking, false);
  for (const listener of listeners) listener(new Event('voiceschanged'));
  assert.deepEqual(calls, ['cancel', 'cancel']);
  assert.equal(listeners.size, 0);
});

test('rejects when asynchronous Chromium voice loading exceeds its finite deadline', async () => {
  const listeners = new Set();
  const adapter = createChromiumNarrationAdapter({ synthesis: {
    getVoices: () => [], addEventListener: (_name, listener) => listeners.add(listener),
    removeEventListener: (_name, listener) => listeners.delete(listener), cancel() {}, speak() {},
  }, Utterance: class {}, voicesTimeoutMs: 10 });
  await assert.rejects(adapter.speak('No platform voice'), /音声/u);
  assert.equal(listeners.size, 0);
});
