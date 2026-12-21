export function migrateSessionTaskForCore(task, roleDefinitions) {
  if (!task || !Array.isArray(task.roles) || !Array.isArray(task.workflow?.stages)
      || !Array.isArray(roleDefinitions)) throw new TypeError('Task and role definitions are required.');
  const definitions = new Map(roleDefinitions.map((role) => [role.id, role]));
  for (const id of ['core', 'reporter']) {
    if (!definitions.get(id)?.system_prompt || !definitions.get(id)?.input_schema || !definitions.get(id)?.output_schema) {
      throw new TypeError(`Required system role definition is missing: ${id}`);
    }
  }
  const stages = task.workflow.stages;
  if (new Set(stages.map((stage) => stage?.id)).size !== stages.length
      || stages.some((stage) => typeof stage?.id !== 'string' || !stage.id)) {
    throw new TypeError('Workflow stage IDs must be unique and nonempty.');
  }
  const existingCore = stages.find((stage) => stage.id === 'Core');
  if (existingCore && existingCore.role !== 'core') throw new TypeError('The reserved Core stage belongs to another role.');
  const updated = structuredClone(task);
  let changed = false;
  for (const id of ['core', 'reporter', ...(definitions.has('charactor') ? ['charactor'] : [])]) {
    const matches = updated.roles.filter((role) => role?.id === id);
    if (matches.length > 1) throw new TypeError(`Duplicate system role: ${id}`);
    if (!matches.length) { updated.roles.push(structuredClone(definitions.get(id))); changed = true; }
  }
  for (const role of updated.roles) {
    if (typeof role.display_name !== 'string' || !role.display_name.trim()) {
      role.display_name = definitions.get(role.id)?.display_name || role.id;
      changed = true;
    }
  }
  const workflow = updated.workflow;
  for (const [key, value] of Object.entries({ waiting_state: 'AwaitUser', replan_state: 'ReplanCore', max_core_replans_per_query: 2 })) {
    if (!Object.hasOwn(workflow, key)) { workflow[key] = value; changed = true; }
  }
  if (!existingCore) {
    const next = workflow.stages[0]?.id ?? workflow.terminal_state;
    if (typeof next !== 'string' || !next) throw new TypeError('Workflow has no initial or terminal stage.');
    workflow.stages.unshift({ id: 'Core', role: 'core', allowed_next_stages: [next], default_next: next, transitions: [{ next }] });
    changed = true;
  } else if (workflow.stages[0].id !== 'Core') {
    workflow.stages = [workflow.stages.find((stage) => stage.id === 'Core'), ...workflow.stages.filter((stage) => stage.id !== 'Core')];
    changed = true;
  }
  if (Object.hasOwn(workflow, 'initial_stage')) { delete workflow.initial_stage; changed = true; }
  return { task: updated, changed };
}
