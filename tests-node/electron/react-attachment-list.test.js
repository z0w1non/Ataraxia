import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { createAttachmentListRows, createDraftInputSourceRows } from '../../src/electron/react-attachment-list.js';
import { readFile } from 'node:fs/promises';

test('添付一覧は種類ごとの解除操作と説明を保持し、パスを安全に表示する', () => {
  for (const [kind, attribute] of [['reference', 'data-remove-reference-path'], ['media', 'data-remove-workspace-media-path']]) {
    const rows = createAttachmentListRows([{ path: 'a<&.txt' }], { kind, formatLabel: (path) => '解除 ' + path });
    const html = renderToStaticMarkup(createElement('ul', null, rows));
    assert.match(html, /a&lt;&amp;\.txt/u);
    assert.ok(html.includes(attribute));
    assert.match(html, /aria-label="解除 a&lt;&amp;\.txt"/u);
    assert.match(html, /data-tooltip="解除 a&lt;&amp;\.txt"/u);
    assert.match(html, /data-icon="trash"/u);
  }
  assert.throws(() => createAttachmentListRows([], { kind: 'unknown', formatLabel: String }), TypeError);
});

test('添付解除のReact属性は親のクリック処理と対象パスに接続する', async () => {
  const source = await readFile(new URL('../../src/electron/project-ui.js', import.meta.url), 'utf8');
  for (const [kind, owner, attribute, property, collection] of [
    ['reference', 'workspaceReferenceList', 'data-remove-reference-path', 'removeReferencePath', 'selectedReferenceAttachments'],
    ['media', 'workspaceMediaAttachmentList', 'data-remove-workspace-media-path', 'removeWorkspaceMediaPath', 'selectedWorkspaceMediaAttachments'],
  ]) {
    const html = renderToStaticMarkup(createElement('ul', null,
      createAttachmentListRows([{ path: 'sample' }], { kind, formatLabel: String })));
    assert.ok(html.includes(attribute + '="sample"'));
    const handler = source.split(owner + ".addEventListener('click'")[1]?.split('\n});')[0];
    assert.ok(handler?.includes("closest('button[" + attribute + "]')"));
    assert.ok(handler.includes(collection + '.filter('));
    assert.ok(handler.includes('button.dataset.' + property));
  }
});

test('下書き入力源は種類と概要を安全に表示して個別に解除できる', () => {
  const rows = createDraftInputSourceRows([{ id: '1', kind: 'memory', preview: '<text>' }],
    { labels: { memory: '個人メモリ' }, removeLabel: (label) => '外す ' + label });
  const html = renderToStaticMarkup(createElement('ul', null, rows));
  assert.match(html, /&lt;text&gt;/u);
  assert.match(html, /data-remove-draft-source="1"/u);
  assert.match(html, /aria-label="外す 個人メモリ"/u);
  assert.throws(() => createDraftInputSourceRows([{ id: '1', kind: 'unknown' }], { labels: {}, removeLabel: String }), TypeError);
});
