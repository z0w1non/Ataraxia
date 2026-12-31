import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationMediaProgress } from '../../src/electron/react-workflow-progress.js';

test('生成カードは実測値の有無と完了成果物を区別する', () => {
  const html = renderToStaticMarkup(createElement(ConversationMediaProgress, {
    translate: value => value, onOpen() {}, onCancel() {},
    jobs: [
      { index: 0, type: 'image', name: '空', status: 'complete', reference: { id: 'image' } },
      { index: 1, type: 'video', name: '海', status: 'running', stage: 'generating', progress: 42, startedAt: Date.now() },
      { index: 2, type: 'speech', name: '朗読', status: 'queued' },
      { index: 3, type: 'music', name: '曲', status: 'running', stage: 'generating', startedAt: Date.now() },
    ],
  }));
  assert.match(html, /1 \/ 4/u);
  assert.match(html, /value="42"/u);
  assert.equal((html.match(/<progress\b/gu) ?? []).length, 1);
  assert.equal((html.match(/value="42"/gu) ?? []).length, 1);
  assert.match(html, /成果物を開く/u);
  assert.match(html, /42%/u);
  assert.doesNotMatch(html, /依頼を停止/u);
  assert.match(html, /aria-label="海：この生成を取消"/u);
  assert.match(html, /data-icon="dialog-close"/u);
});
