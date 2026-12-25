import { createElement } from 'react';
import { FilePathLabel, UiButton } from './react-ui-components.js';

// 解除操作は一覧の既存イベント処理へ委譲する。
export function createAttachmentListRows(attachments, { kind, formatLabel }) {
  if (!Array.isArray(attachments) || !['reference', 'media'].includes(kind) || typeof formatLabel !== 'function') {
    throw new TypeError('添付一覧の指定が不正です。');
  }
  const attribute = kind === 'reference' ? 'data-remove-reference-path' : 'data-remove-workspace-media-path';
  return attachments.map(({ path }) => {
    const label = formatLabel(path);
    return createElement('li', { key: path }, createElement(FilePathLabel, { path }),
      createElement(UiButton, { className: 'ui-button icon-button', icon: 'trash', label, tooltip: label, [attribute]: path }));
  });
}


// 下書きへ挿入した入力源を、本文の編集状態と独立して識別する。
export function createDraftInputSourceRows(sources, { labels, removeLabel }) {
  if (!Array.isArray(sources) || typeof removeLabel !== 'function'
      || sources.some((source) => typeof source?.id !== 'string' || !['memory', 'web', 'media'].includes(source.kind)
        || typeof source.preview !== 'string' || typeof labels?.[source.kind] !== 'string')) {
    throw new TypeError('下書きの入力源が不正です。');
  }
  return sources.map(({ id, kind, preview }) => {
    const label = labels[kind];
    const accessible = removeLabel(label);
    return createElement('li', { key: id }, createElement('span', null, label + ' · ' + preview),
      createElement(UiButton, { className: 'ui-button icon-button', icon: 'trash', label: accessible,
        tooltip: accessible, 'data-remove-draft-source': id }));
  });
}
