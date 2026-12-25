// Policies come from trusted settings, never from a model's proposed operation.
export const AGENT_PERMISSION_OPERATIONS = Object.freeze([
  'file.read', 'file.search', 'file.create', 'file.edit', 'file.move', 'file.delete',
  'command.run', 'process.start', 'process.stop', 'network.fetch', 'network.send',
  'api.call', 'mcp.invoke', 'session.read', 'session.create', 'session.delete',
  'project.create', 'project.delete', 'model.change', 'tool.change', 'agent.parallel', 'agent.autonomous',
  'settings.change', 'permissions.change',
  'goal.set', 'goal.change', 'goal.clear', 'goal.mode.enable', 'goal.mode.disable', 'goal.limits.change', 'goal.request.send',
]);
const operations = new Set(AGENT_PERMISSION_OPERATIONS);
const decisions = ['allow', 'confirm', 'deny'];
const levels = ['application', 'project', 'session'];
const ruleKeys = new Set(['operation', 'decision', 'locked', 'pathPrefix', 'extension', 'commandId', 'endpoint', 'dataType', 'server', 'tool', 'owner']);
const targetKeys = new Set(['path', 'destination', 'commandId', 'arguments', 'payloadHash', 'endpoint', 'dataType', 'server', 'tool', 'owner', 'id']);
const bounded = (value) => typeof value === 'string' && value.length > 0 && value.length <= 4096 && !/[\u0000-\u001f\u007f]/u.test(value);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

function relativePath(value) {
  if (!bounded(value) || /^[\\/]|^[A-Za-z]:|:/u.test(value)) throw new Error('Invalid path');
  if (value === '.') return '.';
  const parts = value.replace(/\\/gu, '/').split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || /[<>:"|?*]|[. ]$/u.test(part)
      || /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?$/iu.test(part))) throw new Error('Invalid path');
  return parts.join('/').toLowerCase();
}

function validateRule(rule) {
  if (!record(rule) || Object.keys(rule).some((key) => !ruleKeys.has(key))
      || !operations.has(rule.operation) || !decisions.includes(rule.decision)
      || (rule.locked !== undefined && typeof rule.locked !== 'boolean')) throw new Error('Invalid rule');
  for (const key of ['pathPrefix', 'extension', 'commandId', 'endpoint', 'dataType', 'server', 'tool', 'owner']) {
    if (rule[key] !== undefined && !bounded(rule[key])) throw new Error('Invalid selector');
  }
  if (rule.pathPrefix !== undefined) relativePath(rule.pathPrefix);
  if (rule.extension !== undefined && !/^\.[a-z0-9]+$/iu.test(rule.extension)) throw new Error('Invalid extension');
}

function matches(rule, operation, target, path) {
  if (rule.operation !== operation) return false;
  if (rule.pathPrefix !== undefined) {
    const prefix = relativePath(rule.pathPrefix);
    if (!path || (prefix !== '.' && path !== prefix && !path.startsWith(prefix + '/'))) return false;
  }
  if (rule.extension !== undefined && (!path || !path.endsWith(rule.extension.toLowerCase()))) return false;
  return ['commandId', 'endpoint', 'dataType', 'server', 'tool', 'owner']
    .every((key) => rule[key] === undefined || rule[key] === target[key]);
}

export function evaluateAgentPermission(request, policies) {
  const denied = { decision: 'deny', source: 'invalid' };
  try {
    if (!record(request) || !operations.has(request.operation) || !bounded(request.project) || !bounded(request.session)
        || !record(request.target) || Object.keys(request.target).some((key) => !targetKeys.has(key))
        || !Array.isArray(policies) || policies.length < 1 || policies.length > 3) return denied;
    for (const [key, value] of Object.entries(request.target)) {
      if (key === 'arguments') {
        if (!Array.isArray(value) || value.length > 64 || value.some((arg) => typeof arg !== 'string' || arg.length > 4096)) return denied;
      } else if (!bounded(value)) return denied;
    }
    const required = {
      'command.run': ['commandId', 'arguments'], 'process.start': ['id', 'owner'], 'process.stop': ['id', 'owner'],
      'network.fetch': ['endpoint', 'dataType'], 'network.send': ['endpoint', 'dataType', 'payloadHash'],
      'api.call': ['endpoint', 'server', 'tool', 'payloadHash'], 'mcp.invoke': ['server', 'tool', 'payloadHash'],
      'session.read': ['id'], 'session.create': ['id'], 'session.delete': ['id'],
      'project.create': ['id'], 'project.delete': ['id'], 'model.change': ['id'], 'tool.change': ['id'],
      'settings.change': ['id'], 'permissions.change': ['id'],
      'goal.set': ['id'], 'goal.change': ['id'], 'goal.clear': ['id'], 'goal.mode.enable': ['id'],
      'goal.mode.disable': ['id'], 'goal.limits.change': ['id'], 'goal.request.send': ['id'],
    }[request.operation] ?? [];
    if (required.some((key) => !Object.hasOwn(request.target, key))) return denied;
    // Permission administration is reserved for the trusted settings interface.
    if (request.operation === 'permissions.change') return { decision: 'deny', source: 'locked' };
    if (request.target.payloadHash !== undefined && !/^[a-f0-9]{64}$/u.test(request.target.payloadHash)) return denied;
    if (request.target.endpoint !== undefined) {
      const url = new URL(request.target.endpoint);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash) return denied;
    }
    const paths = request.operation.startsWith('file.')
      ? [relativePath(request.target.path), ...(request.operation === 'file.move' ? [relativePath(request.target.destination)] : [])]
      : [undefined];
    if (request.operation === 'command.run' && (!request.target.commandId || !Array.isArray(request.target.arguments))) return denied;
    let result = { decision: 'deny', source: 'application' };
    const perPath = paths.map((path) => {
      let chosen = null, cap = 0;
      for (const [index, policy] of policies.entries()) {
        if (policy === undefined && index > 0) continue;
        if (!record(policy) || Object.keys(policy).some((key) => key !== 'rules')
            || !Array.isArray(policy.rules) || policy.rules.length > 1024) throw new Error('Invalid policy');
        policy.rules.forEach(validateRule);
        const applicable = policy.rules.filter((rule) => matches(rule, request.operation, request.target, path));
        if (!applicable.length) continue;
        const strictest = applicable.reduce((a, b) => decisions.indexOf(a.decision) >= decisions.indexOf(b.decision) ? a : b);
        if (index === 0 || chosen !== null) chosen = { decision: strictest.decision, source: levels[index] };
        for (const rule of applicable.filter((entry) => entry.locked === true)) cap = Math.max(cap, decisions.indexOf(rule.decision));
      }
      if (!chosen) return { decision: 'deny', source: 'application' };
      return decisions.indexOf(chosen.decision) < cap ? { decision: decisions[cap], source: 'locked' } : chosen;
    });
    for (const candidate of perPath) {
      if (decisions.indexOf(candidate.decision) >= decisions.indexOf(result.decision) || result.source === 'application') result = candidate;
    }
    return result;
  } catch {
    return denied;
  }
}

// The existing process runner cannot confine a child to workspace paths or
// intercept its network traffic. A restricted policy cannot safely authorize
// an unconfined child, even when its command is registered and task-approved.
export function permitsUnconfinedAgentProcess(policies) {
  const affected = new Set(['file.read', 'file.search', 'file.create', 'file.edit', 'file.move', 'file.delete',
    'network.fetch', 'network.send', 'api.call', 'mcp.invoke', 'process.start', 'process.stop']);
  try {
    if (!Array.isArray(policies) || !policies[0]) return false;
    for (const operation of affected) {
      const application = policies[0].rules.filter((rule) => rule.operation === operation);
      if (!application.some((rule) => rule.decision === 'allow' && Object.keys(rule).every(
        (key) => ['operation', 'decision', 'locked'].includes(key)))) return false;
    }
    return policies.filter(Boolean).every((policy) => policy.rules.filter((rule) => affected.has(rule.operation))
      .every((rule) => rule.decision === 'allow' && Object.keys(rule).every(
        (key) => ['operation', 'decision', 'locked'].includes(key))));
  } catch {
    return false;
  }
}
