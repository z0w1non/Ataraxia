import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createChromiumNarrationAdapter } from '../../src/electron/narration-renderer.js';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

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

test('Chromium narration adapter rejects an environment with no available voices before starting speech', () => {
  const calls = [];
  const adapter = createChromiumNarrationAdapter({
    synthesis: { getVoices: () => [], cancel: () => calls.push('cancel'), speak: () => calls.push('speak') },
    Utterance: class { constructor(text) { this.text = text; } },
  });

  assert.throws(() => adapter.speak('回答です'), /音声/u);
  assert.deepEqual(calls, []);
});

test('available Chromium voices are used and narration locale text is platform-neutral', async () => {
  const calls = [];
  const adapter = createChromiumNarrationAdapter({
    synthesis: { getVoices: () => [{ name: 'Test voice' }], cancel: () => calls.push('cancel'), speak: (value) => calls.push(value.text) },
    Utterance: class { constructor(text) { this.text = text; } },
  });
  adapter.speak('Final answer');
  assert.deepEqual(calls, ['cancel', 'Final answer']);

  for (const locale of ['ja', 'en']) {
    const localeText = await readFile(path.join(repositoryRoot, 'locales', `${locale}.json`), 'utf8');
    const messages = JSON.parse(localeText.replace(/^\uFEFF/u, ''));
    assert.doesNotMatch(messages.gui_narration_started, /Windows/u);
    assert.doesNotMatch(messages.gui_narration_unavailable, /Windows/u);
  }
});
