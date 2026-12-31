import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

// Markdownの描画と選択範囲の接続は呼び出し側に渡す。
export function ConversationQuote({ quote, label, mountQuote }) {
  return element('div', { className: 'conversation-quote-source',
    ref: typeof mountQuote === 'function' ? (node) => node ? mountQuote(node, quote.body, quote.id, quote.primary) : undefined : undefined },
  element('div', { className: 'conversation-markdown-body', 'data-quote-source-id': quote.id,
    ...(quote.primary ? { 'data-quote-primary-body': 'true' } : {}) }, typeof mountQuote === 'function' ? null : quote.body),
  element(UiButton, { id: 'conversation-quote-' + quote.id, 'data-action': 'conversation-quote',
    'data-quote-selection': 'true', hidden: true, disabled: true }, label));
}
