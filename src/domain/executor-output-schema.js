const commandIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const maximumTaskCommands = 64;

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'EXECUTOR_SCHEMA_INVALID' });
}

export function createExecutorOutputSchema(outputSchema, allowedCommands) {
  if (!outputSchema || typeof outputSchema !== 'object' || Array.isArray(outputSchema)
      || !Array.isArray(allowedCommands) || allowedCommands.length > maximumTaskCommands) {
    throw invalid('Executor output schema requires a valid schema and bounded approved command list.');
  }
  const commandIds = allowedCommands.map((command) => command?.id);
  if (commandIds.some((id) => typeof id !== 'string' || !commandIdPattern.test(id))
      || new Set(commandIds).size !== commandIds.length) {
    throw invalid('Executor approved command IDs are invalid or duplicated.');
  }
  const commands = outputSchema.properties?.commands;
  if (commands?.type !== 'array' || commands.items?.type !== 'object'
      || commands.items.properties?.command_id?.type !== 'string') {
    throw invalid('Executor output schema has no command ID array contract.');
  }
  const candidate = structuredClone(outputSchema);
  const declaredMaximum = candidate.properties.commands.maxItems;
  candidate.properties.commands.maxItems = Number.isSafeInteger(declaredMaximum) && declaredMaximum >= 0
    ? Math.min(declaredMaximum, commandIds.length) : commandIds.length;
  if (commandIds.length > 0) candidate.properties.commands.items.properties.command_id.enum = commandIds;
  else delete candidate.properties.commands.items.properties.command_id.enum;
  return candidate;
}
