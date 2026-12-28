import { createElement as element } from 'react';
import { FilePathLabel, UiButton } from './react-ui-components.js';

export function createTemporaryMessageRows(messages) {
  return messages.map((message, index) => element('li', { key: 'temporary:' + index, 'data-list-key': 'temporary:' + index,
    'data-entry-kind': message.role === 'user' ? 'user_query' : 'assistant_report' },
  element('p', null, message.content)));
}

export function createRelatedResultRows(results, describe) {
  return results.map((entry, index) => element('li', { key: index },
    element('small', null, describe(entry)), element('p', null, entry.body)));
}

export function createArtifactRows(items, { openLabel, unavailableLabel, revealLabel, launchLabel }) {
  return items.map((item) => element('li', { key: item.relative_path },
    element(FilePathLabel, { path: item.relative_path }), item.previewable
      ? element(UiButton, { 'data-read-workspace-artifact-path': item.relative_path }, openLabel)
      : element('span', null, unavailableLabel(item.unavailable_reason)),
    revealLabel ? element(UiButton, { 'data-workspace-action': 'reveal', 'data-file': item.relative_path }, revealLabel) : null,
    launchLabel && item.canOpen ? element(UiButton, { 'data-workspace-action': 'open', 'data-file': item.relative_path }, launchLabel) : null));
}
