import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CandidateNavigationControls } from '../../src/electron/react-conversation-navigation.js';

test('候補切替は端と実行中を無効にし、選択先の識別子と件数を表示する', () => {
  const html = renderToStaticMarkup(createElement(CandidateNavigationControls, {
    selected: 0, candidates: [{ id: 'a' }, { id: 'b' }], ownerId: 'q', ownerIndex: 4,
    workflowActive: false, translate: String,
  }));
  assert.match(html, /data-icon="chevron-left"[^>]*|data-icon="chevron-left"/u);
  assert.match(html, /disabled=""/u);
  assert.match(html, /data-select-candidate-request-id="q"/u);
  assert.match(html, /data-select-candidate-id="b"/u);
  assert.match(html, /data-select-candidate-entry-index="4"/u);
  assert.match(html, /1 \/ 2/u);
  const busy = renderToStaticMarkup(createElement(CandidateNavigationControls, {
    selected: 1, candidates: [{ id: 'a' }, { id: 'b' }], ownerId: 'q', ownerIndex: 4,
    workflowActive: true, translate: String,
  }));
  assert.equal((busy.match(/disabled=""/gu) ?? []).length, 2);
});
