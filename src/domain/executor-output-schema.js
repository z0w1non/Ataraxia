const commandIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u;
const maximumTaskCommands = 64;
const emptyFileHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

function invalid(message) {
  return Object.assign(new TypeError(message), { code: 'EXECUTOR_SCHEMA_INVALID' });
}

export function createExecutorOutputSchema(outputSchema, allowedCommands, artifactContract, workspaceFiles = []) {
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
  const usesSections = artifactContract?.paths?.length === 1 && artifactContract.pathActions?.length === 1
    && artifactContract.pathActions[0].action === 'create' && artifactContract.headings?.length > 0;
  if (!usesSections && Array.isArray(artifactContract?.paths) && artifactContract.paths.length > 0) {
    const changes = candidate.properties.file_changes;
    const fields = changes?.items?.properties;
    if (changes?.type !== 'array' || fields?.path?.type !== 'string' || fields?.action?.type !== 'string') {
      throw invalid('Explicit artifacts require a file change path and action contract.');
    }
    changes.minItems = artifactContract.paths.length;
    changes.maxItems = artifactContract.paths.length;
    fields.path.enum = [...artifactContract.paths];
    if (Array.isArray(artifactContract.pathActions) && artifactContract.pathActions.length === artifactContract.paths.length) {
      fields.action.enum = [...new Set(artifactContract.pathActions.map(({ action }) => action))];
      const hashes = artifactContract.pathActions.map(({ path, action }) => action === 'create' ? emptyFileHash
        : workspaceFiles.find((file) => file?.path === path && file.content_available === true)?.sha256);
      if (fields.base_hash?.type === 'string' && hashes.every((hash) => typeof hash === 'string' && /^[0-9a-f]{64}$/u.test(hash))) {
        const itemSchema = changes.items;
        changes.items = { anyOf: artifactContract.pathActions.map(({ path, action }, index) => {
          const variant = structuredClone(itemSchema);
          variant.properties.path.enum = [path];
          variant.properties.action.enum = [action];
          variant.properties.base_hash.enum = [hashes[index]];
          return variant;
        }) };
      }
    }
  }
  if (artifactContract && Array.isArray(artifactContract.paths) && artifactContract.paths.length === 1
      && artifactContract.pathActions?.length === 1 && artifactContract.pathActions[0].action === 'create'
      && Array.isArray(artifactContract.headings) && artifactContract.headings.length > 0) {
    if (!candidate.properties.file_changes || !candidate.required?.includes('file_changes')) {
      throw invalid('Explicit artifact sections require the standard file_changes output contract.');
    }
    candidate.required = candidate.required.filter((key) => key !== 'file_changes');
    candidate.properties.artifact_sections = {
      type: 'object',
      required: [...artifactContract.headings],
      properties: Object.fromEntries(artifactContract.headings.map((heading) => [heading, { type: 'string', minLength: 1 }])),
      additionalProperties: false,
    };
  }
  return candidate;
}
