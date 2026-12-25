export const WORKSPACE_COMMAND_SHORTCUTS = Object.freeze(['Control+Shift+P', 'Control+Shift+O', 'Control+Shift+U', 'Control+Shift+Y']);

export function findWorkspaceCommands(commands, query = '', recent = []) {
  const normalize = value => String(value).normalize('NFKC').toLocaleLowerCase();
  const words = normalize(query).trim().split(/\s+/u).filter(Boolean);
  return commands.filter(command => words.every(word => normalize([command.id, command.label, ...command.keywords].join(' ')).includes(word)))
    .sort((a, b) => (recent.includes(a.id) ? recent.indexOf(a.id) : Infinity) - (recent.includes(b.id) ? recent.indexOf(b.id) : Infinity));
}

export function parseComposerCommand(value) {
  if (typeof value !== 'string' || value.length > 128 || !/^\/[^/\r\n]*$/u.test(value)) return null;
  return value.slice(1);
}

export function resolveCommandShortcut(event, shortcut) {
  return !event?.isComposing && WORKSPACE_COMMAND_SHORTCUTS.includes(shortcut) && event.ctrlKey && event.shiftKey
    && !event.altKey && !event.metaKey && shortcut.endsWith('+' + String(event.key).toUpperCase());
}
