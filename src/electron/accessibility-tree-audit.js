const namedInteractiveRoles = new Set([
  'button', 'link', 'checkbox', 'radio', 'switch', 'textbox', 'searchbox', 'combobox', 'listbox', 'option',
  'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'treeitem', 'slider', 'spinbutton',
]);

export function summarizeAccessibilityTree(nodes) {
  if (!Array.isArray(nodes)) throw new TypeError('A Chromium accessibility tree is required.');
  const unnamed = [];
  let inspectedCount = 0;
  for (const node of nodes) {
    const role = node?.role?.value;
    const backendDOMNodeId = node?.backendDOMNodeId;
    const focusable = node?.properties?.some((property) => property?.name === 'focusable'
      && property?.value?.value === true) === true;
    if (node?.ignored === true || (typeof role !== 'string' && !focusable)) continue;
    if (!namedInteractiveRoles.has(role) && !focusable) continue;
    if (typeof role !== 'string' || !Number.isSafeInteger(backendDOMNodeId) || backendDOMNodeId <= 0) {
      throw new TypeError('An accessibility node is missing its role or backend DOM identity.');
    }
    inspectedCount += 1;
    if (typeof node.name?.value !== 'string' || !node.name.value.trim()) {
      unnamed.push({ role, backendDOMNodeId });
    }
  }
  return Object.freeze({ inspectedCount, unnamed: Object.freeze(unnamed) });
}

export function summarizeNavigationLandmarks(nodes) {
  if (!Array.isArray(nodes)) throw new TypeError('A Chromium accessibility tree is required.');
  const navigationNodes = nodes.filter((node) => node?.ignored !== true && node?.role?.value === 'navigation');
  const namedCount = navigationNodes.filter((node) => typeof node.name?.value === 'string' && node.name.value.trim()).length;
  return Object.freeze({ count: navigationNodes.length, namedCount, unnamedCount: navigationNodes.length - namedCount });
}

export function summarizeDialogAccessibilityTree(nodes) {
  if (!Array.isArray(nodes)) throw new TypeError('A Chromium accessibility tree is required.');
  const dialogs = nodes.filter((node) => node?.ignored !== true && node?.role?.value === 'dialog');
  const dialogNames = [];
  const unnamed = [];
  for (const dialog of dialogs) {
    if (typeof dialog.name?.value !== 'string' || !dialog.name.value.trim()) {
      unnamed.push({ role: 'dialog', backendDOMNodeId: dialog.backendDOMNodeId });
    } else {
      dialogNames.push(dialog.name.value);
    }
  }
  return Object.freeze({ dialogCount: dialogs.length, dialogNames: Object.freeze(dialogNames),
    unnamedDialogs: Object.freeze(unnamed), interactive: summarizeAccessibilityTree(nodes) });
}
