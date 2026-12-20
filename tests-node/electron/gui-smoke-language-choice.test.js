import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectMessageTranslation } from '../../src/electron/gui-smoke-message-translation.js';
import { settingsSearchSmokeScript } from '../../src/electron/gui-smoke-settings-search.js';

test('翻訳は共有候補の実操作で言語を選択し設定検索は配置安定を短い間隔で測る', () => {
  assert.match(inspectMessageTranslation.toString(), /data-language-value/u);
  assert.doesNotMatch(inspectMessageTranslation.toString(), /\.options/u);
  assert.match(settingsSearchSmokeScript, /stableFrames < 3/u);
  assert.match(settingsSearchSmokeScript, /scrollObserved/u);
  assert.match(settingsSearchSmokeScript, /await waitForRestoredScroll\(\)/u);
  assert.doesNotMatch(settingsSearchSmokeScript, /\}, 100\);/u);
});
