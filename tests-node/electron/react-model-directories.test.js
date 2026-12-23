import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModelDirectoryRows } from '../../src/electron/react-model-directories.js';

test('探索先の削除操作は対象とボタンを渡し、名前を表示する', () => {
  const calls = [];
  const props = { directories: ['example'], label: (path) => '除外 ' + path,
    onRemove: (...args) => calls.push(args) };
  const [row] = ModelDirectoryRows(props);
  const button = row.props.children[1];
  const target = {};
  button.props.onClick({ currentTarget: target });
  assert.deepEqual(calls, [['example', target]]);
  const html = renderToStaticMarkup(createElement('ul', null, createElement(ModelDirectoryRows, props)));
  assert.match(html, /aria-label="除外 example"/);
  assert.match(html, /data-icon="remove-directory-reference"/);
});
