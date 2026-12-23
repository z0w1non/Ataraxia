import { createElement } from 'react';

export function McpResourceFields({ names, onInput }) {
  return names.flatMap((name) => {
    const id = 'mcp-resource-variable-' + name;
    return [
      createElement('label', { key: 'label:' + name, className: 'ui-label', htmlFor: id }, name),
      createElement('input', { key: 'input:' + name, className: 'ui-input', id, maxLength: 512,
        'data-template-variable': name, autoComplete: 'off', onInput }),
    ];
  });
}
