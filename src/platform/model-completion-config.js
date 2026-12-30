import { validateWorkflowBudgetSettings } from '../domain/workflow-request-budget.js';

function validPort(value) {
  return Number.isSafeInteger(value) && value >= 1 && value <= 65_535;
}

// 所有中の接続先と一致するときだけ、起動したファイル名を生成方針の識別に使う。
export function withOwnedModelProfile(config, identity) {
  if (!identity || typeof identity.model_id !== 'string' || !identity.model_id || !validPort(identity.port)) return config;
  let endpoint;
  try { endpoint = new URL(config.api_server); } catch { return config; }
  const host = typeof identity.host === 'string' ? identity.host.replace(/^\[|\]$/gu, '').toLowerCase() : '';
  if (endpoint.protocol !== 'http:' || endpoint.hostname.replace(/^\[|\]$/gu, '').toLowerCase() !== host
      || Number(endpoint.port || 80) !== identity.port) return config;
  return Object.freeze({ ...config, generation_profile_model_id: identity.model_id });
}

export function createModelCompletionConfig(applicationConfig = {}, settings = {}) {
  if (applicationConfig === null || typeof applicationConfig !== 'object' || Array.isArray(applicationConfig)
      || settings === null || typeof settings !== 'object' || Array.isArray(settings)) {
    throw new TypeError('Model configuration must be objects.');
  }
  if (applicationConfig.core_generation_policy !== undefined
      && !['configured', 'structured'].includes(applicationConfig.core_generation_policy)) {
    throw new TypeError('Invalid Core generation policy.');
  }
  const profileCatalogPresent = Array.isArray(settings.connection_profiles);
  const profiles = profileCatalogPresent ? settings.connection_profiles : [];
  let profile;
  if (profiles.length > 0) {
    profile = profiles.find((candidate) => candidate?.id === settings.active_connection_profile_id);
    if (!profile) throw new TypeError('The active model connection profile is not defined.');
  } else if (!profileCatalogPresent) {
    profile = settings.server;
  }
  if (!profile || typeof profile !== 'object') throw new TypeError('A model server or active profile is required.');
  const protocol = profile.protocol ?? 'koboldcpp';
  if (!['koboldcpp', 'openai-chat-completions'].includes(protocol)) {
    throw new TypeError('Model protocol is unsupported.');
  }
  const host = profile.host;
  const port = profile.port;
  if (typeof host !== 'string' || !host.trim() || /[\s/@?#]/.test(host)
      || host.includes('://') || !validPort(port)) {
    throw new TypeError('Model host or port is invalid.');
  }
  const urlHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
  let serverUrl;
  try { serverUrl = new URL(`http://${urlHost}:${port}`); }
  catch { throw new TypeError('Model host is invalid.'); }
  if (serverUrl.username || serverUrl.password || serverUrl.pathname !== '/' || serverUrl.search || serverUrl.hash) {
    throw new TypeError('Model host must not contain credentials or URL components.');
  }
  const generatePath = profile.generate_path ?? '/v1/chat/completions';
  if (typeof generatePath !== 'string' || !generatePath.startsWith('/') || generatePath.startsWith('//')
      || generatePath.split('/').some((segment) => segment === '..') || /[\r\n\0]/.test(generatePath)) {
    throw new TypeError('Model completion endpoint path is invalid.');
  }
  const retryLimit = applicationConfig.json_retry_limit ?? 0;
  if (!Number.isSafeInteger(retryLimit) || retryLimit < -1) throw new RangeError('JSON retry limit is invalid.');
  const parameters = settings.request_parameters;
  const budget = applicationConfig.workflow_budget === undefined ? undefined
    : validateWorkflowBudgetSettings(applicationConfig.workflow_budget);
  if (parameters !== undefined && (parameters === null || typeof parameters !== 'object' || Array.isArray(parameters))) {
    throw new TypeError('Model request parameters must be an object.');
  }
  return Object.freeze({
    api_server: serverUrl.origin,
    generate_path: generatePath,
    protocol,
    ...(profile.local_backend === undefined ? {} : { local_backend: profile.local_backend }),
    ...(typeof profile.model_id === 'string' ? { model_id: profile.model_id } : {}),
    override: structuredClone(parameters ?? {}),
    ...(applicationConfig.generation_profiles === undefined ? {} : { generation_profiles: structuredClone(applicationConfig.generation_profiles) }),
    ...(applicationConfig.core_generation_policy === undefined ? {} : { core_generation_policy: applicationConfig.core_generation_policy }),
    token_count_path: profile.token_count_path ?? '/api/extra/tokencount',
    token_count_request_format: profile.token_count_request_format ?? 'messages',
    token_count_response_field: profile.token_count_response_field ?? 'value',
    context_compression: structuredClone(applicationConfig.context_compression ?? { enabled: false }),
    ...(budget?.enabled ? { workflow_budget: { max_model_calls: budget.max_model_calls,
      max_generated_tokens: budget.max_generated_tokens, max_elapsed_ms: budget.max_elapsed_ms } } : {}),
    thinking_enabled: settings.thinking_enabled === true,
    json_retry_limit: retryLimit,
    streaming_enabled: applicationConfig.streaming_enabled !== false,
    llm_input_format: applicationConfig.llm_input_format ?? 'json',
    json_pretty: applicationConfig.json_pretty !== false,
    json_indent: Number.isSafeInteger(applicationConfig.json_indent) ? applicationConfig.json_indent : 2,
    user_output_language: applicationConfig.user_output_language ?? 'Japanese',
    input_media_types: structuredClone(profile.input_media_types ?? []),
  });
}
