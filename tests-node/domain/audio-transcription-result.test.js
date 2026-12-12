import test from 'node:test';
import assert from 'node:assert/strict';
import { containsExpectedWhisperPhrase } from '../../src/domain/audio-transcription-result.js';

test('Whisper synthetic phrase check accepts casing, punctuation and unrelated words', () => {
  assert.equal(containsExpectedWhisperPhrase('Turn left at the next street.'), true);
  assert.equal(containsExpectedWhisperPhrase('Please TURN left at next street!'), true);
});

test('Whisper synthetic phrase check rejects a wrong direction, unrelated or empty result', () => {
  assert.equal(containsExpectedWhisperPhrase('Turn right at the next street.'), false);
  assert.equal(containsExpectedWhisperPhrase('The weather is sunny.'), false);
  assert.equal(containsExpectedWhisperPhrase(''), false);
  assert.equal(containsExpectedWhisperPhrase('   '), false);
  assert.equal(containsExpectedWhisperPhrase(null), false);
});

test('Whisper synthetic phrase check requires whole words', () => {
  assert.equal(containsExpectedWhisperPhrase('turntable leftist annex streets'), false);
});
