import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTemporaryMessageRows, createRelatedResultRows, createArtifactRows } from '../../src/electron/react-conversation-results.js';

const markup = (rows) => renderToStaticMarkup(createElement('ul', null, rows));
test('一時会話と検索結果は本文をエスケープし、役割と出典を表示する', () => {
  assert.match(markup(createTemporaryMessageRows([{ role: 'user', content: '<private>' }])),
    /data-entry-kind="user_query"><p>&lt;private&gt;<\/p>/u);
  assert.match(markup(createRelatedResultRows([{ body: '<result>' }], () => '日時 · 90%')),
    /<small>日時 · 90%<\/small><p>&lt;result&gt;<\/p>/u);
});
test('成果物はプレビュー可能な行だけ対象パスを持つ操作を表示する', () => {
  const html = markup(createArtifactRows([{ relative_path: 'a.txt', previewable: true },
    { relative_path: 'b.bin', previewable: false, unavailable_reason: 'too_large' }], {
    openLabel: '開く', unavailableLabel: (reason) => reason,
  }));
  assert.match(html, /data-read-workspace-artifact-path="a.txt"/u);
  assert.doesNotMatch(html, /data-read-workspace-artifact-path="b.bin"/u);
  assert.match(html, /too_large/u);
});
