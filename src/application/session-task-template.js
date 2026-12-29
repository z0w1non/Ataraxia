const sessionIdPattern = /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;

function resolveSchema(roleContracts, reference) {
  const schema = typeof reference === 'string' ? roleContracts.schemas[reference] : reference;
  if (schema === null || typeof schema !== 'object' || Array.isArray(schema) || schema.type !== 'object') {
    throw new TypeError('Role contract schema is missing or invalid.');
  }
  return structuredClone(schema);
}

// 候補は明示的に有効化した新規タスクだけに追加する。既存タスクの契約は変更しない。
export function resolveConfiguredTaskRoles(roleContracts) {
  const roles = roleContracts.generic_agent.roles;
  const candidates = roleContracts.candidate_roles;
  if (candidates === undefined) return roles;
  if (!candidates || !Array.isArray(candidates.enabled) || !candidates.purposes
      || typeof candidates.purposes !== 'object' || Array.isArray(candidates.purposes)
      || typeof candidates.input_schema_ref !== 'string' || typeof candidates.output_schema_ref !== 'string') {
    throw new TypeError('Candidate role contracts are invalid.');
  }
  const ids = new Set(roles.map(role => role?.id));
  const ordering = candidates.after_if_selected ?? {};
  const substitutes = candidates.substitutes_for ?? {};
  if (!substitutes || typeof substitutes !== 'object' || Array.isArray(substitutes)
      || Object.entries(substitutes).some(([id, targets]) => !Object.hasOwn(candidates.purposes, id)
        || !Array.isArray(targets) || !targets.length || new Set(targets).size !== targets.length
        || targets.some(target => !['researcher', 'reviewer', 'planner'].includes(target) || !ids.has(target)))) {
    throw new TypeError('Candidate role substitutions are invalid.');
  }
  if (!ordering || typeof ordering !== 'object' || Array.isArray(ordering)
      || Object.entries(ordering).some(([id, after]) => !Object.hasOwn(candidates.purposes, id)
        || !Array.isArray(after) || new Set(after).size !== after.length || after.some(other =>
          typeof other !== 'string' || other === id || !Object.hasOwn(candidates.purposes, other)))) {
    throw new TypeError('Candidate role ordering is invalid.');
  }
  const visiting = new Set(), checked = new Set();
  function checkOrder(id) {
    if (visiting.has(id)) throw new TypeError('Candidate role ordering contains a cycle.');
    if (checked.has(id)) return;
    visiting.add(id);
    for (const predecessor of Object.hasOwn(ordering, id) ? ordering[id] : []) checkOrder(predecessor);
    visiting.delete(id); checked.add(id);
  }
  for (const id of Object.keys(ordering)) checkOrder(id);
  const enabledIds = new Set([...ids, ...candidates.enabled]);
  const selected = candidates.enabled.map(id => {
    if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(id)
        || ids.has(id) || !Object.hasOwn(candidates.purposes, id)
        || typeof candidates.purposes[id] !== 'string' || !candidates.purposes[id].trim()) {
      throw new TypeError('Candidate role selection is invalid.');
    }
    ids.add(id);
    const predecessors = Object.hasOwn(ordering, id) ? ordering[id].filter(other => enabledIds.has(other)) : [];
    return { id, system_prompt: `agent_${id}`, purpose: candidates.purposes[id],
      ...(Object.hasOwn(substitutes, id) ? { substitutes_for: [...substitutes[id]] } : {}),
      ...(predecessors.length ? { after_if_selected: predecessors } : {}),
      input_schema_ref: candidates.input_schema_ref, output_schema_ref: candidates.output_schema_ref,
      message_structure: { roles: ['system', 'user'] } };
  });
  return [...roles, ...selected];
}

export function createSessionTaskRoleDefinitions({ roleContracts, locale }) {
  if (roleContracts === null || typeof roleContracts !== 'object'
      || roleContracts.schemas === null || typeof roleContracts.schemas !== 'object'
      || !Array.isArray(roleContracts.generic_agent?.roles) || roleContracts.generic_agent.roles.length === 0
      || locale === null || typeof locale !== 'object' || Array.isArray(locale)) {
    throw new TypeError('Session task creation requires a valid ID, workspace path, role contracts, and locale.');
  }

  const seenRoleIds = new Set();
  const roles = resolveConfiguredTaskRoles(roleContracts).map((role) => {
    if (role === null || typeof role !== 'object' || Array.isArray(role)
        || typeof role.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(role.id)
        || seenRoleIds.has(role.id)
        || typeof role.system_prompt !== 'string' || !role.system_prompt.trim()
        || typeof role.purpose !== 'string' || !role.purpose.trim()
        || (role.generation_style !== undefined && !['precise', 'balanced', 'expressive'].includes(role.generation_style))
        || !Array.isArray(role.message_structure?.roles)
        || !role.message_structure.roles.includes('system') || !role.message_structure.roles.includes('user')) {
      throw new TypeError('Role contracts contain an invalid role definition.');
    }
    seenRoleIds.add(role.id);
    const localizedName = locale[`gui_role_${role.id}`];
    const outputSchema = resolveSchema(roleContracts, role.output_schema_ref);
    if (outputSchema.properties?.result?.type !== 'string'
        || !Array.isArray(outputSchema.required) || !outputSchema.required.includes('result')) {
      throw new TypeError(`Role '${role.id}' output schema must require a string result.`);
    }
    return {
      id: role.id,
      display_name: typeof localizedName === 'string' && localizedName.trim() ? localizedName : role.id,
      system_prompt: role.system_prompt,
      purpose: role.purpose,
      ...(role.generation_style ? { generation_style: role.generation_style } : {}),
      ...(role.substitutes_for ? { substitutes_for: [...role.substitutes_for] } : {}),
      ...(role.after_if_selected ? { after_if_selected: [...role.after_if_selected] } : {}),
      input_schema: resolveSchema(roleContracts, role.input_schema_ref),
      output_schema: outputSchema,
    };
  });

  return roles;
}

export function createSessionTaskTemplate({ sessionId, workspaceDirectory, roleContracts, locale }) {
  if (typeof sessionId !== 'string' || !sessionIdPattern.test(sessionId)
      || typeof workspaceDirectory !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(workspaceDirectory)) {
    throw new TypeError('Session task creation requires a valid ID and workspace path.');
  }
  const roles = createSessionTaskRoleDefinitions({ roleContracts, locale });
  if (!roles.some((role) => role.id === 'core')) {
    throw new TypeError('Session task creation requires the core role for the initial workflow stage.');
  }
  return {
    name: sessionId,
    goal: '',
    request_media_paths: [],
    request_reference_paths: [],
    request_reference_hashes: {},
    context: '',
    constraints: [],
    working_directory: workspaceDirectory,
    approved_command_ids: [],
    approved_command_policy_hashes: {},
    workflow: {
      terminal_state: 'Complete',
      waiting_state: 'AwaitUser',
      replan_state: 'ReplanCore',
      max_core_replans_per_query: 2,
      stages: [{
        id: 'Core',
        role: 'core',
        allowed_next_stages: ['Core'],
        default_next: 'Core',
        transitions: [{ next: 'Core' }],
      }],
    },
    roles,
  };
}
