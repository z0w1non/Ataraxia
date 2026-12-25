// The trusted workflow supplies the exact actions for this execution. Model output
// can select an action, but cannot supply a new identity, policy, or service.
const denied = () => Object.assign(new Error('Agent resource operation is outside the assigned scope.'), {
  code: 'AGENT_RESOURCE_DENIED',
});
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && value.trim() === value && !/[\u0000-\u001f\u007f]/u.test(value);
const projectName = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value);
const sessionId = value => typeof value === 'string' && /^session-[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/u.test(value);
const operations = new Set(['session.read', 'session.create', 'session.delete', 'project.create', 'project.delete',
  'model.change', 'tool.change']);

export function createAgentResourceOperations({ context, allowedActions, permissions, projects, sessions, conversations,
  modelSettings, mcpServers } = {}) {
  if (!record(context) || Object.keys(context).some(key => !['project', 'session', 'requestId'].includes(key))
      || !projectName(context.project) || !sessionId(context.session) || !text(context.requestId)
      || typeof permissions?.run !== 'function' || !Array.isArray(allowedActions) || allowedActions.length > 256) throw denied();
  const origin = structuredClone(context);
  function validate(action) {
    if (!record(action) || Object.keys(action).some(key => !['operation', 'target'].includes(key))
        || !operations.has(action.operation) || !record(action.target)) throw denied();
    const { operation, target } = action;
    const fields = operation === 'session.create' ? ['title'] : operation === 'project.create' ? ['name']
      : operation === 'tool.change' ? ['id', 'tool'] : ['id'];
    if (Object.keys(target).length !== fields.length || fields.some(key => !Object.hasOwn(target, key)) || !text(target[fields[0]])) throw denied();
    if (operation === 'project.create' && !projectName(target.name)) throw denied();
    if (operation === 'project.delete' && !projectName(target.id)) throw denied();
    if (operation === 'project.delete' && target.id.toLowerCase() === origin.project.toLowerCase()) throw denied();
    if (['session.read', 'session.delete'].includes(operation) && !sessionId(target.id)) throw denied();
    if (operation === 'session.delete' && target.id.toLowerCase() === origin.session.toLowerCase()) throw denied();
    if (operation === 'tool.change' && !['enable-server', 'disable-server'].includes(target.tool)) throw denied();
    return { operation, target: Object.fromEntries(fields.map(key => [key, target[key]])) };
  }
  const key = action => JSON.stringify(action);
  const allowed = new Set(allowedActions.map(action => key(validate(action))));
  const running = new Set(), consumed = new Set();
  function dispatch({ operation, target }, signal, idempotencyKey) {
    signal.throwIfAborted();
    const { tool } = target;
    const id = target.id ?? target.title ?? target.name;
    const routes = {
      'session.read': () => conversations?.getConversation?.(origin.project, id),
      'session.create': () => sessions?.createSession?.(origin.project, id),
      'session.delete': () => sessions?.deleteSession?.(origin.project, id),
      'project.create': () => projects?.createProject?.(id),
      'project.delete': () => projects?.deleteProject?.(id),
      // Select an existing application-wide profile without accepting connection settings.
      'model.change': async () => { await modelSettings.selectConnectionProfile(id); return { id }; },
      // A server switch changes availability only. Invocation still requires its own permission.
      'tool.change': () => mcpServers?.setServerEnabled?.(id, tool === 'enable-server'),
    };
    const owners = { 'session.read': conversations?.getConversation, 'session.create': sessions?.createSession,
      'session.delete': sessions?.deleteSession, 'project.create': projects?.createProject, 'project.delete': projects?.deleteProject,
      'model.change': modelSettings?.selectConnectionProfile, 'tool.change': mcpServers?.setServerEnabled };
    if (typeof owners[operation] !== 'function') throw denied();
    // A service may commit and then fail while reporting its result. Never replay that mutation.
    if (operation !== 'session.read') consumed.add(idempotencyKey);
    return routes[operation]();
  }
  return Object.freeze({
    async execute(proposal, { signal } = {}) {
      const action = validate(proposal), id = key(action);
      if (!allowed.has(id) || running.has(id) || consumed.has(id)
          || (signal !== undefined && !(signal instanceof AbortSignal))) throw denied();
      signal?.throwIfAborted();
      running.add(id);
      try {
        // Creation has no generated ID yet. Bind the requested title/name and its scope.
        const target = action.operation === 'session.create' ? { id: action.target.title, owner: 'project' }
          : action.operation === 'project.create' ? { id: action.target.name, owner: 'application' }
          : action.operation === 'tool.change' ? { ...action.target, server: action.target.id, owner: 'application' }
          : action.operation === 'model.change' ? { ...action.target, owner: 'application' } : action.target;
        return await permissions.run({ ...origin, ...action, target }, permissionSignal => dispatch(action, permissionSignal, id), { signal });
      } finally { running.delete(id); }
    },
  });
}
