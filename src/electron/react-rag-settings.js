import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export const ragFields = [
  ['reference_max_file_bytes', '資料ごとの最大バイト数', 1024, 4194304, 1],
  ['reference_max_total_bytes', '資料全体の最大バイト数', 1024, 16777216, 1],
  ['reference_max_files', '最大資料数', 1, 2048, 1],
  ['reference_max_results', 'RAGの最大検索結果数', 1, 32, 1],
  ['reference_max_context_bytes', '最大コンテキストバイト数', 1, 262144, 1],
  ['reference_chunk_characters', '抜粋の最大文字数', 128, 8192, 1],
  ['reference_max_embedding_chunks', '意味検索の最大抜粋数', 1, 4096, 1],
  ['reference_min_similarity', '意味検索の最小類似度', 0, 1, 'any'],
];

export function RagSettingsFields({ translate }) {
  const choice = (label, attributes) => element('label', { key: label }, translate(label),
    element('select', { ...attributes, 'aria-label': translate(label), defaultValue: '' },
      [['', '上位設定を継承'], ['true', '有効'], ['false', '無効']].map(([value, text]) =>
        element('option', { key: value, value }, translate(text)))));
  return [
    choice('自動検索', { 'data-rag-enabled': '' }),
    choice('意味検索を必須にする', { 'data-rag-setting': 'reference_semantic_required',
      title: translate('有効時は意味検索を利用できない資料を自動検索結果に含めません。') }),
    ...ragFields.map(([key, label, min, max, step]) => element('label', { key }, translate(label),
      element('input', { type: 'number', min, max, step, 'data-rag-setting': key }))),
  ];
}

export function RagSearchResults({ items, emptyText }) {
  if (!items.length) return element('li', null, emptyText);
  return items.map((item, index) => element('li', { key: index },
    `${item.path}:${item.line_start}–${item.line_end}\nSHA-256: ${item.source_sha256}\n${item.content}`));
}

export function RagDialogControls({ kind, translate }) {
  const button = (label, attributes = {}) => element(UiButton, { key: label, ...attributes }, translate(label));
  if (kind === 'workspace') return [
    button('資料索引を再構築', { 'data-workspace-index-rebuild': '' }),
    button('再構築を中止', { 'data-workspace-index-stop': '', disabled: true }),
    element('input', { key: 'query', className: 'ui-input', type: 'search', maxLength: 4096,
      'data-workspace-index-query': '', placeholder: translate('資料の検索語を入力'), 'aria-label': translate('資料の検索語を入力') }),
    button('検索根拠を確認', { 'data-workspace-index-search': '' }),
  ];
  if (kind === 'index') return button('会話索引を再計算', { 'data-conversation-index-retry': '' });
  return [
    button('保存', { 'data-rag-save': '', disabled: true }),
    button('すべて継承', { 'data-rag-reset': '', disabled: true }),
    button('キャンセル', { 'data-rag-cancel': '' }),
  ];
}
