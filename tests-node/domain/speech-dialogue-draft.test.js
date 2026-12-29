import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechDialogueDraft } from '../../src/domain/speech-dialogue-draft.js';

test('引用された会話と地の文を指定話者の順序で分ける', () => {
  assert.deepEqual(createSpeechDialogueDraft('朝になった。 「おはよう。」彼は『行こう』と言った。', { narration: 1, dialogue: 2 }), [
    { text: '朝になった。', speaker: 1, pauseMs: 0 },
    { text: 'おはよう。', speaker: 2, pauseMs: 0 },
    { text: '彼は', speaker: 1, pauseMs: 0 },
    { text: '行こう', speaker: 2, pauseMs: 0 },
    { text: 'と言った。', speaker: 1, pauseMs: 0 }
  ]);
  assert.equal(createSpeechDialogueDraft('「本に『引用』とある。」', { narration: 1, dialogue: 2 })[0].text, '本に『引用』とある。');
  assert.equal(createSpeechDialogueDraft('長文。'.repeat(5000), { narration: 0, dialogue: 0 })[0].text.length, 15000);
});

test('対応しない引用符と上限超過は原稿を割り当てない', () => {
  const speakers = { narration: 0, dialogue: 1 };
  for (const input of ['「未閉鎖', '閉じ括弧」', '「『不一致」』', '「」', 'x'.repeat(20001), '「x」'.repeat(65)]) {
    assert.throws(() => createSpeechDialogueDraft(input, speakers));
  }
  assert.throws(() => createSpeechDialogueDraft('本文', { narration: -1, dialogue: 0 }));
  assert.throws(() => createSpeechDialogueDraft('本文', { narration: 0, dialogue: 1.5 }));
});
