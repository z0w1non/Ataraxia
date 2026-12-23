import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ConversationEditFields, ConversationDeleteFields, ConversationImportChoices } from '../../src/electron/react-conversation-dialogs.js';

test('会話取込候補は先頭だけを選択し名前と識別子を保持する', () => {
  const html = renderToStaticMarkup(createElement(ConversationImportChoices, {
    choices: [{ id: 'one', title: '最初' }, { id: 'two', title: '' }], translate: String,
  }));
  assert.match(html, /name="conversation-import-choice"[^>]*checked=""[^>]*value="one"/u);
  assert.match(html, /value="two"/u);
  assert.equal((html.match(/checked=""/gu) ?? []).length, 1);
  assert.match(html, /無題の会話/u);
});

test('会話編集は元の本文と対象名を表示し、保存と取消を分ける', () => {
  const html = renderToStaticMarkup(createElement(ConversationEditFields, {
    titleId: 'title', title: '編集', description: '説明', body: '本文', save: '保存', cancel: '取消',
  }));
  assert.match(html, /aria-label="編集"/u);
  assert.match(html, /<textarea[^>]*>本文<\/textarea>/u);
  assert.match(html, /role="status"/u);
  assert.match(html, /data-icon="save"/u);
});

test('会話削除確認は警告と取消・削除を表示する', () => {
  const html = renderToStaticMarkup(createElement(ConversationDeleteFields, {
    titleId: 'title', title: '削除', warning: '警告', cancel: '取消', remove: '削除する',
  }));
  assert.match(html, /id="title"/u);
  assert.match(html, /警告/u);
  assert.ok(html.indexOf('取消') < html.indexOf('削除する'));
});
