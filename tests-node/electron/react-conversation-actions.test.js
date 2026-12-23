import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationActions } from '../../src/electron/react-conversation-actions.js';

test('会話操作は識別子、アクセシブルな名前、選択状態を保持する', () => {
  const html = renderToStaticMarkup(createElement(ConversationActions, { translate: String, actions: [
    { kind: 'button', icon: 'eye', label: '文脈', data: { setContextVisibilityIndex: '2' }, pressed: true },
    { kind: 'group', buttons: [{ icon: 'star', label: 'お気に入り', data: { favoriteCandidateId: 'a' }, pressed: false }] },
    { kind: 'button', icon: 'refresh', label: '再生成', data: { regenerateAnswer: 'true' }, disabled: true },
  ] }));
  assert.match(html, /data-set-context-visibility-index="2"/u);
  assert.match(html, /aria-label="文脈"/u);
  assert.match(html, /data-tooltip="文脈"/u);
  assert.match(html, /role="group"/u);
  assert.match(html, /data-favorite-candidate-id="a"/u);
  assert.match(html, /aria-pressed="false"/u);
  assert.match(html, /disabled=""/u);
});
import { projectConversationActions } from '../../src/electron/conversation-action-model.js';
import { CandidateNavigationControls } from '../../src/electron/react-conversation-navigation.js';
import { readFile } from 'node:fs/promises';

test('会話操作と候補切替の実描画属性をクリック委譲先が受け取れる', async () => {
  const request = { kind: 'user_query', entry_id: 'q', turn_status: 'completed', active_candidate_id: 'a',
    response_candidates: [{ id: 'a', response_text: '回答', manifest: 'base', snapshot_revision: 1 }] };
  const answer = { kind: 'assistant_report', parent_entry_id: 'q', body: '\u0060\u0060\u0060js\ncode\n\u0060\u0060\u0060' };
  const project = (entry, index) => projectConversationActions({ entry, index, entries: [request, answer],
    latestRequestIndex: 0, latestAnswerIndex: 1, lastMessageIndex: 1, translate: String,
    formatUi: (parts, ...values) => parts[0] + values.join('') });
  const html = [request, answer].map((entry, index) => renderToStaticMarkup(createElement(ConversationActions, {
    actions: project(entry, index), translate: String,
  }))).join('') + renderToStaticMarkup(createElement(CandidateNavigationControls, {
    selected: 0, candidates: [{ id: 'a' }, { id: 'b' }], ownerId: 'q', ownerIndex: 0, translate: String,
  }));
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  for (const attributes of [
    ['set-context-visibility-index'], ['translate-entry-index'], ['branch-entry-index'], ['favorite-request-id', 'favorite-candidate-id'],
    ['follow-up-entry-index'], ['refine-request-id', 'refine-candidate-id'],
    ['compare-models-entry-index'], ['narrate-entry-index'], ['copy-code-blocks'], ['select-candidate-request-id', 'select-candidate-id'],
    ['conversation-entry-action'],
  ]) {
    const selector = 'button' + attributes.map((attribute) => '[data-' + attribute + ']').join('');
    const buttons = html.match(/<button\b[^>]*>/gu) ?? [];
    assert.ok(buttons.some((button) => attributes.every((attribute) => button.includes('data-' + attribute + '='))), selector);
    if (attributes[0] !== 'conversation-entry-action' && attributes[0] !== 'set-context-visibility-index') {
      assert.ok(source.includes("event.target.closest('" + selector + "')"), selector);
    }
  }
});
