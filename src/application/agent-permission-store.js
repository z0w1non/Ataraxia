import { AGENT_PERMISSION_OPERATIONS, evaluateAgentPermission } from '../domain/agent-permission.js';
import { utf8ByteLength } from '../domain/utf8-byte-length.js';

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const name = (value) => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\u0000-\u001f\u007f]/u.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
const invalid = () => Object.assign(new TypeError('Invalid agent permission settings.'), { code: 'AGENT_PERMISSION_SETTINGS_INVALID' });
const existingOperations = new Set(['file.read', 'file.search', 'file.create', 'file.edit', 'command.run']);
const defaultRules = AGENT_PERMISSION_OPERATIONS.map((operation) => ({
  operation, decision: operation === 'permissions.change' ? 'deny' : operation === 'process.start' || existingOperations.has(operation) ? 'allow' : 'confirm',
  ...(operation === 'process.start' ? { owner: 'workspace' } : {}),
  ...(operation === 'permissions.change' ? { locked: true } : {}),
}));
export const createDefaultAgentPermissionSettings = () => ({
  version: 1, application: { rules: structuredClone(defaultRules) }, projects: {}, sessions: {},
});

export function validateAgentPermissionSettings(value) {
  if (!record(value) || Object.keys(value).some((key) => !['version', 'application', 'projects', 'sessions', 'presets'].includes(key))
      || value.version !== 1 || !record(value.projects) || !record(value.sessions)
      || utf8ByteLength(JSON.stringify(value)) > 1_048_576) throw invalid();
  const checkLayer = (layer) => {
    const result = evaluateAgentPermission({ operation: 'file.read', project: 'p', session: 's', target: { path: '.' } }, [layer]);
    if (result.source === 'invalid') throw invalid();
  };
  checkLayer(value.application);
  if (value.presets !== undefined) {
    if (!record(value.presets) || Object.keys(value.presets).length > 100) throw invalid();
    for (const [id, layer] of Object.entries(value.presets)) {
      if (!name(id)) throw invalid();
      checkLayer(layer);
    }
  }
  if (Object.keys(value.projects).length > 1024 || Object.keys(value.sessions).length > 1024) throw invalid();
  for (const [project, layer] of Object.entries(value.projects)) {
    if (!name(project)) throw invalid();
    checkLayer(layer);
  }
  for (const [project, sessions] of Object.entries(value.sessions)) {
    if (!name(project) || !record(sessions) || Object.keys(sessions).length > 4096) throw invalid();
    for (const [session, layer] of Object.entries(sessions)) {
      if (!name(session)) throw invalid();
      checkLayer(layer);
    }
  }
  return structuredClone(value);
}

// Persistence is owned by the application. Only a trusted settings UI may call save.
export function createAgentPermissionStore({ read, write, onChange = () => {}, auditChange = async () => {} }) {
  if ([read, write, onChange, auditChange].some((port) => typeof port !== 'function')) throw new TypeError('Permission store ports are required.');
  let queue = Promise.resolve();
  async function get() {
    let value;
    try { value = await read(); }
    catch (error) { if (error?.code !== 'ENOENT') throw error; }
    return validateAgentPermissionSettings(value === undefined ? createDefaultAgentPermissionSettings() : value);
  }
  return Object.freeze({
    get,
    async layers({ project, session }) {
      if (!name(project) || !name(session)) throw invalid();
      const settings = await get();
      return [settings.application, Object.hasOwn(settings.projects, project) ? settings.projects[project] : undefined,
        Object.hasOwn(settings.sessions, project) && Object.hasOwn(settings.sessions[project], session)
          ? settings.sessions[project][session] : undefined];
    },
    save(candidate, expected) {
      const update = queue.then(async () => {
        const current = await get();
        if (JSON.stringify(current) !== JSON.stringify(expected)) {
          throw Object.assign(new Error('Agent permission settings changed.'), { code: 'AGENT_PERMISSION_STALE' });
        }
        const validated = validateAgentPermissionSettings(candidate);
        await auditChange('starting', current, validated);
        try { await write(validated); }
        catch (error) { await auditChange('failed', current, validated); throw error; }
        onChange();
        await auditChange('completed', current, validated);
        return structuredClone(validated);
      });
      queue = update.catch(() => undefined);
      return update;
    },
  });
}
