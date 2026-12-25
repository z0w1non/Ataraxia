import { findWorkspaceCommands, parseComposerCommand, resolveCommandShortcut, WORKSPACE_COMMAND_SHORTCUTS } from '../domain/workspace-command-search.js';
import { createUiButton } from './ui-control-catalog.js';

export function connectWorkspaceCommandPalette({ document, commands, shortcut, saveShortcut }) {
  const find = id => document.getElementById(id);
  const dialog = find('workspace-command-palette');
  const search = document.getElementById('workspace-command-search');
  const composer = find('conversation-request'), suggestions = find('composer-command-suggestions');
  const shortcutSelect = document.getElementById('workspace-command-shortcut');
  let recent = [], currentShortcut = WORKSPACE_COMMAND_SHORTCUTS.includes(shortcut) ? shortcut : WORKSPACE_COMMAND_SHORTCUTS[0];
  let matches = [], selected = 0, opener;
  for (const value of WORKSPACE_COMMAND_SHORTCUTS) {
    const option = document.createElement('option'); option.value = value; option.textContent = value; shortcutSelect.append(option);
  }
  shortcutSelect.value = currentShortcut;
  shortcutSelect.addEventListener('change', async () => {
    const candidate = shortcutSelect.value;
    try {
      if (!WORKSPACE_COMMAND_SHORTCUTS.includes(candidate)) throw new Error();
      await saveShortcut(candidate); currentShortcut = candidate;
    } catch { shortcutSelect.value = currentShortcut; }
  });
  function choose(command, fromComposer) {
    if (!command || !command.available()) return;
    recent = [command.id, ...recent.filter(id => id !== command.id)].slice(0, 12);
    if (fromComposer) {
      composer.value = ''; composer.dispatchEvent(new Event('input', { bubbles: true })); suggestions.hidden = true;
    } else dialog.close('selected');
    command.run();
  }
  function render(container, query, fromComposer) {
    matches = findWorkspaceCommands(commands, query, recent).filter(command => command.available());
    selected = Math.min(selected, Math.max(0, matches.length - 1));
    container.replaceChildren();
    matches.forEach((command, index) => {
      const button = createUiButton(document, command.label);
      button.setAttribute('aria-current', String(index === selected));
      button.addEventListener('click', () => choose(command, fromComposer)); container.append(button);
    });
    container.hidden = fromComposer && matches.length === 0;
  }
  function open(target) {
    opener = target; selected = 0; search.value = ''; render(find('workspace-command-list'), '', false);
    if (!dialog.open) dialog.showModal(); search.focus();
  }
  document.getElementById('workspace-command-open').addEventListener('click', event => open(event.currentTarget));
  document.getElementById('workspace-command-close').addEventListener('click', () => dialog.close('cancelled'));
  dialog.addEventListener('close', () => { if (dialog.returnValue !== 'selected') opener?.focus(); });
  search.addEventListener('input', () => { selected = 0; render(find('workspace-command-list'), search.value, false); });
  function navigate(event, container, query, fromComposer) {
    if (event.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || !matches.length) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault(); selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
      render(container, query, fromComposer);
    } else if (event.key === 'Enter') { event.preventDefault(); event.stopImmediatePropagation(); choose(matches[selected], fromComposer); }
  }
  search.addEventListener('keydown', event => navigate(event, find('workspace-command-list'), search.value, false));
  composer.addEventListener('input', event => {
    if (event.isComposing) { suggestions.hidden = true; return; }
    const query = parseComposerCommand(composer.value); selected = 0;
    if (query === null) { suggestions.hidden = true; return; }
    render(suggestions, query, true);
  });
  composer.addEventListener('keydown', event => {
    if (suggestions.hidden) return;
    if (event.key === 'Escape' && !event.isComposing) { event.preventDefault(); suggestions.hidden = true; return; }
    navigate(event, suggestions, parseComposerCommand(composer.value) ?? '', true);
  }, true);
  document.addEventListener('keydown', event => {
    if (!dialog.open && !document.querySelector('dialog[open]') && resolveCommandShortcut(event, currentShortcut)) {
      event.preventDefault(); event.stopImmediatePropagation(); open(document.activeElement);
    }
  }, true);
  return { synchronize(value) { if (WORKSPACE_COMMAND_SHORTCUTS.includes(value)) {
    currentShortcut = value; shortcutSelect.value = value;
  } } };
}
