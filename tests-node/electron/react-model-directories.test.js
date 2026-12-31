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
  const button = row.props.children.find(child => child?.props?.icon === 'remove-directory-reference');
  const target = {};
  button.props.onClick({ currentTarget: target });
  assert.deepEqual(calls, [['example', target]]);
  const html = renderToStaticMarkup(createElement('ul', null, createElement(ModelDirectoryRows, props)));
  assert.match(html, /aria-label="除外 example"/);
  assert.match(html, /data-icon="remove-directory-reference"/);
});

test('保存済み探索先を開く操作は対応する位置を渡す', () => {
  const opened = [];
  const [row] = ModelDirectoryRows({ directories: ['example'], label: String, onRemove() {},
    openLabel: '開く', onOpen: index => opened.push(index) });
  row.props.children.find(child => child?.props?.icon === 'folder-open').props.onClick();
  assert.deepEqual(opened, [0]);
});

test('標準は状態アイコンを表示し、追加先だけに除外操作を表示する', () => {
  const html = renderToStaticMarkup(createElement('ul', null, createElement(ModelDirectoryRows, {
    directories: ['C:\\Models', 'D:\\Models'], standard: 'C:\\Models', standardLabel: '標準',
    label: path => '除外 ' + path, openLabel: '開く', onOpen() {}, onRemove() {}
  })));
  assert.match(html, /role="img" aria-label="標準" data-tooltip="標準"/u);
  assert.equal((html.match(/data-icon="folder-open"/gu) ?? []).length, 2);
  assert.equal((html.match(/data-icon="remove-directory-reference"/gu) ?? []).length, 1);
  assert.match(html, /aria-label="除外 D:\\Models"/u);
});
