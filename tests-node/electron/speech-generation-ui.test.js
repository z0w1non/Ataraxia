import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyntheticSpeechWave } from '../../src/electron/gui-smoke-speech.js';
import { joinSpeechWaves, speechSpeakerLanguage } from '../../src/domain/speech-plan.js';
import { connectSpeechGeneration } from '../../src/electron/speech-generation-ui.js';

test('話者の文化情報を言語タグに揃え、不明な文化は分類しない', () => {
  assert.equal(speechSpeakerLanguage({}, 'voicevox'), 'ja-JP');
  assert.equal(speechSpeakerLanguage({ culture: 'en-US' }, 'windows'), 'en-US');
  assert.equal(speechSpeakerLanguage({ culture: 'ja-JP' }, 'windows'), 'ja-JP');
  for (const culture of ['', 'invalid culture', undefined, 'und']) assert.equal(speechSpeakerLanguage({ culture }, 'windows'), null);
});

test('音声画面は初期区間を作り、破棄時に操作を解除する', () => {
  const listeners = new Map();
  const control = () => ({ disabled: false, addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name) });
  const add = control(), cancel = control(), form = { ...control(), querySelectorAll: () => [] };
  const rows = { children: [], querySelectorAll: () => [], append(row) { this.children.push(row); } };
  const row = { querySelectorAll: () => [], querySelector: () => control(), removeAttribute() {} };
  const template = { cloneNode: () => row };
  const elements = { '#speech-generation-form': form, '#speech-generation-rows': rows, '#speech-generation-row': template,
    '#speech-backend': { ...control(), value: 'voicevox' },
    '#speech-generation-add': add, '#speech-generation-cancel': cancel, '#speech-generation-refresh': control(),
    '#speech-generation-speakers': {}, '#speech-generation-status': {} };
  const ui = connectSpeechGeneration({ document: { querySelector: key => elements[key] }, api: {}, format: key => key });
  assert.equal(rows.children.length, 1); assert.equal(cancel.disabled, true);
  ui.dispose(); assert.equal(listeners.size, 0);
  assert.equal(joinSpeechWaves([{ bytes: createSyntheticSpeechWave(), pauseMs: 0 }]).length, 46);
});
