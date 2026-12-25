import { AGENT_PERMISSION_OPERATIONS, evaluateAgentPermission, permitsUnconfinedAgentProcess } from '../domain/agent-permission.js';
import { createDefaultAgentPermissionSettings, validateAgentPermissionSettings } from './agent-permission-store.js';

const invalid = () => Object.assign(new TypeError('Invalid permission settings request.'), { code: 'AGENT_PERMISSION_SETTINGS_INVALID' });
const stale = () => Object.assign(new Error('Permission settings changed.'), { code: 'AGENT_PERMISSION_STALE' });
const validName = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\u0000-\u001f\u007f]/u.test(value) && !['__proto__', 'constructor', 'prototype'].includes(value);
const presetNames = ['conversation', 'read-only', 'cautious', 'standard', 'autonomous', 'full'];
const basic = createDefaultAgentPermissionSettings().application;
export function agentPermissionPresets() {
  return Object.fromEntries(presetNames.map(name => [name, { rules: AGENT_PERMISSION_OPERATIONS.map(operation => {
    const original = basic.rules.find(rule => rule.operation === operation);
    if (operation === 'permissions.change') return structuredClone(original);
    if (name === 'standard') return structuredClone(original);
    let decision = original.decision;
    if (name === 'conversation') decision = 'deny';
    if (name === 'read-only') decision = ['file.read', 'file.search', 'session.read'].includes(operation) ? 'allow' : 'deny';
    if (name === 'cautious') decision = 'confirm';
    if (name === 'autonomous') decision = ['file.read', 'file.search', 'file.create', 'file.edit', 'command.run'].includes(operation) ? 'allow' : 'confirm';
    if (name === 'full') decision = 'allow';
    return { operation, decision };
  }) }]));
}

function context(scope) {
  if (!scope || !['application', 'project', 'session'].includes(scope.level)
      || (scope.level !== 'application' && !validName(scope.project))
      || (scope.level === 'session' && !validName(scope.session))) throw invalid();
  return { project: scope.level === 'application' ? 'preview' : scope.project,
    session: scope.level === 'session' ? scope.session : 'preview' };
}
function targetFor(operation) {
  if (operation.startsWith('file.')) return operation === 'file.move' ? { path: '.', destination: 'preview' } : { path: '.' };
  if (operation === 'command.run') return { commandId: 'preview', arguments: [] };
  if (operation.startsWith('process.')) return { id: 'preview', owner: 'workspace' };
  if (operation.startsWith('network.')) return { endpoint: 'https://example.invalid/', dataType: 'preview', payloadHash: '0'.repeat(64) };
  if (operation === 'api.call') return { endpoint: 'https://example.invalid/', server: 'preview', tool: 'preview', payloadHash: '0'.repeat(64) };
  if (operation === 'mcp.invoke') return { server: 'preview', tool: 'preview', payloadHash: '0'.repeat(64) };
  return { id: 'preview' };
}

export function createAgentPermissionSettingsApplication({ store, permissions, hashText, auditStore }) {
  if (!store || !permissions || typeof hashText !== 'function') throw invalid();
  const revision = value => hashText(JSON.stringify(value));
  function layers(settings, scope) {
    const { project, session } = context(scope);
    const projectLayer = Object.hasOwn(settings.projects, project) ? settings.projects[project] : undefined;
    const sessions = Object.hasOwn(settings.sessions, project) ? settings.sessions[project] : undefined;
    return [settings.application, scope.level === 'application' ? undefined : projectLayer,
      scope.level === 'session' && sessions && Object.hasOwn(sessions, session) ? sessions[session] : undefined];
  }
  function layerAt(settings, scope) { return layers(settings, scope)[['application', 'project', 'session'].indexOf(scope.level)]; }
  function evaluate(settings, scope, draft, operation, target) {
    const identity = context(scope), policies = layers(settings, scope);
    if (draft !== undefined) policies[['application', 'project', 'session'].indexOf(scope.level)] = draft ?? undefined;
    const applicable = policies.slice(0, scope.level === 'application' ? 1 : scope.level === 'project' ? 2 : 3);
    let result = evaluateAgentPermission({ ...identity, operation, target }, applicable);
    if (operation === 'process.start' && target?.owner === 'workspace' && result.decision !== 'deny'
        && !permitsUnconfinedAgentProcess(applicable)) result = { decision: 'deny', source: 'isolation' };
    return { operation, ...result, locked: applicable.some(layer => layer?.rules?.some(rule => rule.operation === operation && rule.locked)) };
  }
  function describe(settings, scope, draft) {
    return AGENT_PERMISSION_OPERATIONS.map(operation => evaluate(settings, scope, draft, operation, targetFor(operation)));
  }
  return Object.freeze({
    async get(scope) {
      context(scope);
      const settings = await store.get();
      return { revision: revision(settings), layer: structuredClone(layerAt(settings, scope) ?? null),
        rows: describe(settings, scope), presets: { ...agentPermissionPresets(), ...settings.presets },
        customPresets: Object.keys(settings.presets ?? {}) };
    },
    async preview(scope, layer) {
      context(scope);
      const settings = await store.get();
      // Reuse the same policy validator as persistence before displaying a draft.
      const candidate = structuredClone(settings);
      assign(candidate, scope, layer);
      validateAgentPermissionSettings(candidate);
      return describe(settings, scope, layer);
    },
    async previewTarget(scope, layer, operation, target) {
      context(scope);
      if (!AGENT_PERMISSION_OPERATIONS.includes(operation)) throw invalid();
      const settings = await store.get(), candidate = structuredClone(settings);
      assign(candidate, scope, layer);
      validateAgentPermissionSettings(candidate);
      return evaluate(settings, scope, layer, operation, target);
    },
    async save(scope, layer, expected) {
      context(scope);
      const current = await store.get();
      if (revision(current) !== expected) throw stale();
      const candidate = structuredClone(current);
      assign(candidate, scope, layer);
      await store.save(candidate, current);
      return this.get(scope);
    },
    async savePreset(name, layer, expected) {
      if (!validName(name) || Object.hasOwn(agentPermissionPresets(), name) || !layer) throw invalid();
      const current = await store.get();
      if (revision(current) !== expected) throw stale();
      const candidate = structuredClone(current);
      candidate.presets ??= {};
      candidate.presets[name] = structuredClone(layer);
      await store.save(candidate, current);
      return this.get({ level: 'application' });
    },
    async approvals(scope) {
      context(scope);
      const filter = scope.level === 'application' ? {} : scope.level === 'project'
        ? { project: scope.project } : { project: scope.project, session: scope.session };
      return { ...permissions.listApprovals(filter), history: auditStore ? await auditStore.list(scope) : [] };
    },
    approve: (id, options) => permissions.approvePending(id, options),
    dismiss: id => permissions.dismissPending(id),
    revoke: id => permissions.revokeApproval(id),
  });
}
function assign(settings, scope, layer) {
  if (scope.level === 'application') {
    if (!layer) throw invalid();
    settings.application = structuredClone(layer);
  } else if (scope.level === 'project') {
    if (layer === null) delete settings.projects[scope.project];
    else settings.projects[scope.project] = structuredClone(layer);
  } else {
    if (layer === null) {
      if (Object.hasOwn(settings.sessions, scope.project)) delete settings.sessions[scope.project][scope.session];
    } else {
      if (!Object.hasOwn(settings.sessions, scope.project)) settings.sessions[scope.project] = {};
      settings.sessions[scope.project][scope.session] = structuredClone(layer);
    }
  }
}
