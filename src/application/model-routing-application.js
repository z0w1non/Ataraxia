import { modelRoutingScope, selectCalibratedModel } from '../domain/model-routing-policy.js';
import { resolveCompletionEndpoint } from '../domain/completion-endpoint.js';

function localEndpoint(config) {
  try {
    const url = new URL(resolveCompletionEndpoint(config));
    return url.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(url.hostname);
  } catch { return false; }
}
function sameConnection(a, b) {
  return a?.api_server === b?.api_server && a?.generate_path === b?.generate_path
    && a?.protocol === b?.protocol && a?.model_id === b?.model_id;
}
// 起動・接続先変更の権限は持たない。明示的に登録された起動済みローカル接続のみを対象とする。
export function createModelRoutingApplication({ getSnapshot, resolveOwnedProfile } = {}) {
  if (typeof getSnapshot !== 'function' || typeof resolveOwnedProfile !== 'function') throw new TypeError('Routing ports are required.');
  return async function routeRole({ role, input, config, signal }) {
    signal?.throwIfAborted();
    const fallback = reason => ({ config, decision: { reason, modelId: null } });
    if (typeof role?.id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/u.test(role.id)) return fallback('invalid_role');
    const modes = input?.interpretation?.modes;
    if (modes !== undefined && (!Array.isArray(modes) || modes.some(mode => !['work', 'conversation', 'roleplay'].includes(mode)))) {
      return fallback('invalid_modes');
    }
    const scope = modelRoutingScope(role.id, modes);
    if (!scope) return fallback('invalid_scope');
    let snapshot;
    try { snapshot = await getSnapshot({ scope, signal }); }
    catch { signal?.throwIfAborted(); return fallback('snapshot_unavailable'); }
    signal?.throwIfAborted();
    if (snapshot?.enabled !== true || !Array.isArray(snapshot.candidates) || snapshot.candidates.length > 64
        || snapshot.candidates.some(candidate => !candidate || typeof candidate.id !== 'string'
          || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u.test(candidate.id))) return fallback('disabled');
    const profiles = [];
    for (const candidate of snapshot.candidates) {
      let owned;
      try { owned = await resolveOwnedProfile(candidate.id, { signal }); }
      catch { signal?.throwIfAborted(); continue; }
      signal?.throwIfAborted();
      if (!owned || owned.revision !== candidate.revision || !localEndpoint(owned.config)) continue;
      const media = input?.workspace_media ?? [];
      const supported = owned.config.input_media_types ?? [];
      const mediaCompatible = Array.isArray(media) && Array.isArray(supported) && media.every(item => typeof item?.mime_type === 'string'
        && supported.includes(item.mime_type));
      profiles.push({ ...candidate, ready: owned.ready === true && mediaCompatible,
        additionalBytes: owned.additionalBytes, additionalVramBytes: owned.additionalVramBytes,
        switchMs: owned.switchMs, config: owned.config });
    }
    const current = profiles.find(profile => profile.id === snapshot.currentId);
    if (!current?.ready || !sameConnection(current.config, config)) return fallback('current_unverified');
    const decision = selectCalibratedModel({ ...snapshot, scope, candidates: profiles });
    if (decision.modelId === snapshot.currentId) return { config, decision };
    const selected = profiles.find(profile => profile.id === decision.modelId);
    if (!selected?.ready) return fallback('selected_unavailable');
    const connectionKeys = ['api_server', 'generate_path', 'protocol', 'local_backend', 'model_id', 'generation_profile_model_id',
      'token_count_path', 'token_count_request_format', 'token_count_response_field', 'input_media_types'];
    const routed = { ...config };
    for (const key of connectionKeys) {
      if (Object.hasOwn(selected.config, key)) routed[key] = structuredClone(selected.config[key]);
      else delete routed[key];
    }
    return { config: routed, decision };
  };
}

// 通常のロール実行と同じ取消・検証・予算経路へ渡す。
export function createRoutedRoleExecution({ executeRole, routeRole, onDecision = () => {} } = {}) {
  if (![executeRole, routeRole, onDecision].every(port => typeof port === 'function')) {
    throw new TypeError('Role routing execution ports are required.');
  }
  return async function executeRoutedRole(args) {
    args.signal?.throwIfAborted();
    const { config, decision } = await routeRole(args);
    args.signal?.throwIfAborted();
    try { Promise.resolve(onDecision({ roleId: args.role.id, reason: decision.reason, modelId: decision.modelId })).catch(() => {}); } catch {}
    return executeRole({ ...args, config });
  };
}
