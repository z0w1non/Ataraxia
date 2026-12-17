import { createUiControlElement } from './ui-control-catalog.js';

export function renderSessionBranchMapList({ document, list, navigation, branchLabel, currentLabel }) {
  const nodes = new Map(navigation.sessions.map((session) => [session.id.toLocaleLowerCase('en-US'),
    { session, children: [] }]));
  const roots = [];
  for (const node of nodes.values()) {
    const parent = node.session.parent_session_id && nodes.get(node.session.parent_session_id.toLocaleLowerCase('en-US'));
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const selectedId = navigation.current_id.toLocaleLowerCase('en-US');
  let nextGroupId = 0;
  list.replaceChildren();
  const render = (items, destination) => {
    for (const node of items) {
      const item = document.createElement('li');
      const row = document.createElement('div');
      row.classList.add('session-branch-map-row');
      const choice = createUiControlElement(document, 'button');
      choice.type = 'button';
      choice.dataset.sessionBranchChoice = node.session.id;
      choice.setAttribute('aria-pressed', String(node.session.id.toLocaleLowerCase('en-US') === selectedId));
      choice.setAttribute('aria-current', String(Boolean(node.session.is_current)));
      choice.textContent = node.session.title?.trim() ? node.session.title : node.session.id;
      if (node.session.is_current) choice.setAttribute('aria-label', currentLabel(choice.textContent));
      if (node.children.length) {
        const children = document.createElement('ul');
        children.id = `session-branch-children-${++nextGroupId}`;
        const toggle = createUiControlElement(document, 'button');
        toggle.type = 'button';
        toggle.classList.add('session-branch-map-toggle');
        toggle.setAttribute('aria-label', `${branchLabel}: ${choice.textContent}`);
        toggle.setAttribute('aria-expanded', 'true');
        toggle.setAttribute('aria-controls', children.id);
        toggle.addEventListener('click', () => {
          children.hidden = !children.hidden;
          toggle.setAttribute('aria-expanded', String(!children.hidden));
        });
        row.append(toggle, choice);
        item.append(row);
        render(node.children, children);
        item.append(children);
      } else {
        row.classList.add('session-branch-map-leaf');
        row.append(choice);
        item.append(row);
      }
      destination.append(item);
    }
  };
  render(roots, list);
}
