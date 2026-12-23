import { createElement as element } from 'react';
import { UiButton } from './react-ui-components.js';

export function CandidateNavigationControls({ selected, candidates, ownerId, ownerIndex, workflowActive, translate }) {
  const button = (direction) => {
    const target = candidates[selected + direction];
    const label = translate(direction < 0 ? '前の回答候補' : '次の回答候補');
    return element(UiButton, { key: direction, className: 'ui-button icon-button',
      icon: direction < 0 ? 'chevron-left' : 'chevron-right', label, tooltip: label,
      disabled: !target || workflowActive === true,
      ...(target ? { 'data-select-candidate-request-id': ownerId, 'data-select-candidate-id': target.id,
        'data-select-candidate-entry-index': String(ownerIndex) } : {}) });
  };
  return [button(-1), element('span', { key: 'count', className: 'conversation-candidate-count' },
    (selected + 1) + ' / ' + candidates.length), button(1)];
}
