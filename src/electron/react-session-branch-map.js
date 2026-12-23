import { createElement, useState } from 'react';
import { UiButton } from './react-ui-components.js';

function branchTree(sessions) {
  const nodes = new Map(sessions.map((session) => [session.id.toLocaleLowerCase('en-US'), { session, children: [] }]));
  const roots = [];
  for (const node of nodes.values()) {
    const parent = node.session.parent_session_id && nodes.get(node.session.parent_session_id.toLocaleLowerCase('en-US'));
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  let group = 0;
  const assign = (items) => items.forEach((node) => {
    if (node.children.length) { node.groupId = `session-branch-children-${++group}`; assign(node.children); }
  });
  assign(roots);
  return roots;
}

function Branch({ node, selected, currentLabel, branchLabel, choose }) {
  const [expanded, setExpanded] = useState(true);
  const { session, children, groupId } = node;
  const title = session.title?.trim() ? session.title : session.id;
  const choice = createElement(UiButton, { 'data-session-branch-choice': session.id,
    'aria-pressed': String(selected.toLocaleLowerCase('en-US') === session.id.toLocaleLowerCase('en-US')),
    'aria-current': String(Boolean(session.is_current)), 'aria-label': session.is_current ? currentLabel(title) : undefined,
    onClick: () => choose(session.id) }, title);
  const toggle = children.length ? createElement(UiButton, { className: 'ui-button session-branch-map-toggle',
    'aria-label': `${branchLabel}: ${title}`, 'aria-expanded': String(expanded), 'aria-controls': groupId,
    onClick: () => setExpanded((value) => !value) }) : null;
  return createElement('li', null,
    createElement('div', { className: 'session-branch-map-row' + (children.length ? '' : ' session-branch-map-leaf') }, toggle, choice),
    children.length ? createElement('ul', { id: groupId, hidden: !expanded }, children.map((child) =>
      createElement(Branch, { key: child.session.id, node: child, selected, currentLabel, branchLabel, choose }))) : null);
}

export function SessionBranchMap({ navigation, branchLabel, currentLabel, onChoice = () => {} }) {
  const [selected, setSelected] = useState(navigation.current_id);
  const choose = (id) => { setSelected(id); onChoice(id); };
  return branchTree(navigation.sessions).map((node) => createElement(Branch, { key: node.session.id, node,
    selected, currentLabel, branchLabel, choose }));
}

export function createSessionBranchMap(props) {
  return createElement(SessionBranchMap, props);
}
