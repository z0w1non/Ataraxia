import test from 'node:test';
import assert from 'node:assert/strict';
import { composeMediaPrompts, validatePromptPolicy, validatePromptComposition, replayPromptPolicy,
  matchesComposedPrompts } from '../../src/domain/common-media-prompts.js';
import { validateLtxVideoRequest } from '../../src/domain/comfy-video-workflow.js';

test('共通プロンプトは正負を独立して追加し個別入力を保持する', () => {
  const request = { prompt: 'lake', negative: 'people' };
  const result = composeMediaPrompts(request, { positive: 'detail', negative: 'watermark' });
  assert.deepEqual(request, { prompt: 'lake', negative: 'people' });
  assert.equal(result.prompt, 'lake, detail');
  assert.equal(result.negative, 'people, watermark');
  assert.deepEqual(result.promptComposition.original, request);
  assert.equal(matchesComposedPrompts(result, request), true);
  assert.equal(matchesComposedPrompts({ ...result, prompt: 'changed' }, request), false);
});

test('置換と省略は理由を要求し指定した側だけに適用する', () => {
  const request = { prompt: 'lake', negative: '', promptPolicy: {
    positive: { mode: 'replace', text: 'watercolor', reason: '水彩に変更' }, negative: { mode: 'off', reason: '省略を指定' }
  } };
  const result = composeMediaPrompts(request, { positive: 'detail', negative: 'blur' });
  assert.equal(result.prompt, 'lake, watercolor');
  assert.equal(result.negative, '');
  assert.deepEqual(validatePromptComposition(result.promptComposition), result.promptComposition);
  assert.equal(matchesComposedPrompts(result, request), true);
  assert.throws(() => validatePromptPolicy({ negative: { mode: 'off' } }));
  assert.throws(() => validatePromptPolicy({ positive: { mode: 'replace', reason: '理由' } }));
  assert.throws(() => validatePromptPolicy({ unknown: { mode: 'auto' } }));
});

test('履歴の再利用は現在の共通設定を重ねず空の設定も保持する', () => {
  const original = composeMediaPrompts({ prompt: 'lake', negative: 'people' }, { positive: 'detail' });
  const replay = composeMediaPrompts({ ...original.promptComposition.original,
    promptPolicy: replayPromptPolicy(original.promptComposition) }, { positive: 'new', negative: 'blur' });
  assert.equal(replay.prompt, original.prompt);
  assert.equal(replay.negative, original.negative);
  const older = composeMediaPrompts({ prompt: 'old', negative: '', promptPolicy: replayPromptPolicy() }, { positive: 'new' });
  assert.equal(older.prompt, 'old');
});

test('合成後の長さと動画の例外指定を検証する', () => {
  assert.throws(() => composeMediaPrompts({ prompt: 'a'.repeat(4000) }, { positive: 'b' }, 4000), RangeError);
  const video = { prompt: 'lake', negative: '', width: 512, height: 320, frames: 17, steps: 8, seed: 1, cfg: 3,
    promptPolicy: { positive: { mode: 'off', reason: '今回は省略' } } };
  assert.deepEqual(validateLtxVideoRequest(video).promptPolicy, video.promptPolicy);
  assert.throws(() => validateLtxVideoRequest({ ...video, promptPolicy: { positive: { mode: 'off' } } }));
});
