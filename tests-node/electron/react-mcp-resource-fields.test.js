import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { McpResourceFields } from '../../src/electron/react-mcp-resource-fields.js';

test('resourceの変数入力は名前と識別子を対応させ、入力変更を通知する', () => {
  const onInput = () => {};
  const fields = McpResourceFields({ names: ['path', 'revision'], onInput });
  assert.equal(fields[0].props.htmlFor, fields[1].props.id);
  assert.equal(fields[1].props.onInput, onInput);
  assert.equal(fields[1].props.maxLength, 512);
  const html = renderToStaticMarkup(createElement(McpResourceFields, { names: ['path'], onInput }));
  assert.match(html, /for="mcp-resource-variable-path"/);
  assert.match(html, /data-template-variable="path"/);
  assert.equal(McpResourceFields({ names: [] }).length, 0);
});
