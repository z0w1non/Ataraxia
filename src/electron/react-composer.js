import { createElement, Fragment } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { snapshotSettingsNode } from './react-settings-controls.js';

// 入力欄のDOMは初期描画後に維持し、日本語IMEと選択範囲を保持する。
export function mountComposer(document) {
  const form = document.querySelector('#conversation-form');
  if (!form) throw new Error('会話入力欄がありません。');
  const content = [...form.childNodes].map((node, index) => snapshotSettingsNode(node, index));
  const root = createRoot(form);
  flushSync(() => root.render(createElement(Fragment, null, ...content)));
  return () => root.unmount();
}
