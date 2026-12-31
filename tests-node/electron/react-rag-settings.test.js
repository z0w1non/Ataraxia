import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RagSettingsFields, RagSearchResults, ragFields } from '../../src/electron/react-rag-settings.js';
import { ragSettingKeys } from '../../src/application/rag-settings-application.js';

test('RAG設定は全上書き項目と継承選択を表示する', () => {
  const html = renderToStaticMarkup(createElement(RagSettingsFields, { translate: (key) => key }));
  assert.deepEqual(['reference_enabled', 'reference_semantic_required', ...ragFields.map(([key]) => key)].sort(), [...ragSettingKeys].sort());
  for (const [key, , min, max, step] of ragFields) {
    assert.ok(html.includes(`data-rag-setting="${key}"`));
    assert.ok(html.includes(`min="${min}" max="${max}" step="${step}"`));
  }
  assert.equal((html.match(/上位設定を継承/gu) ?? []).length, 2);
});

test('RAG検索根拠は内容と位置を表示し空結果を通知する', () => {
  const render = (items) => renderToStaticMarkup(createElement(RagSearchResults, { items, emptyText: 'なし' }));
  assert.match(render([{ path: 'a.md', line_start: 2, line_end: 4, source_sha256: 'abc', content: '<資料>' }]), /a.md:2–4\nSHA-256: abc\n&lt;資料&gt;/u);
  assert.equal(render([]), '<li>なし</li>');
});
