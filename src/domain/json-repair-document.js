import { validateMcpServerCatalog } from './mcp-server.js';
import { validateOpenApiServerCatalog } from './openapi.js';
import { isManagedKoboldCppFlag } from './koboldcpp-launch.js';
import { validateWorkflowBudgetSettings } from './workflow-request-budget.js';

function record(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function fail(message) { throw new TypeError(message); }

function matchesSeedShape(seed, value, prefix = 'settings') {
  if (!record(seed) || !record(value)) return false;
  for (const [key, fallback] of Object.entries(seed)) {
    if (prefix === 'settings.gui' && key === 'background_view' && !Object.hasOwn(value, key)) continue;
    if (prefix === 'settings.gui.background_view' && key === 'autoSelect' && !Object.hasOwn(value, key)) continue;
    if (!Object.hasOwn(value, key)) return false;
    const candidate = value[key];
    if (Array.isArray(fallback)) {
      if (!Array.isArray(candidate)) return false;
    } else if (record(fallback)) {
      if (!matchesSeedShape(fallback, candidate, `${prefix}.${key}`)) return false;
    } else if (typeof candidate !== typeof fallback || (typeof fallback === 'number' && !Number.isFinite(candidate))) {
      return false;
    }
  }
  return true;
}

function validateConfig(value, validateParameters) {
  const view = value.gui?.background_view;
  if (view !== undefined && (!record(view) || !Number.isFinite(view.x) || view.x < 0 || view.x > 1
      || !Number.isFinite(view.y) || view.y < 0 || view.y > 1 || !Number.isFinite(view.scale)
      || view.scale < 1 || view.scale > 4 || typeof view.playing !== 'boolean'
      || (view.autoSelect !== undefined && typeof view.autoSelect !== 'boolean'))) return false;
  try { if (value.workflow_budget !== undefined) validateWorkflowBudgetSettings(value.workflow_budget); }
  catch { return false; }
  if (!['koboldcpp', 'llama-cpp'].includes(value.api_type) || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value.project_name)
      || typeof value.interface_language !== 'string' || !value.interface_language.trim()
      || typeof value.user_output_language !== 'string' || !value.user_output_language.trim()) return false;
  if (value.llm_input_format !== 'json' && value.llm_input_format !== 'markdown') return false;
  if (!Number.isSafeInteger(value.json_indent) || value.json_indent < 0 || value.json_indent > 8
      || !Number.isSafeInteger(value.json_retry_limit) || value.json_retry_limit < -1
      || typeof value.json_pretty !== 'boolean'
      || !record(value.gui) || !['system', 'light', 'dark'].includes(value.gui.theme)
      || (value.gui.density !== undefined && !['compact', 'standard', 'comfortable'].includes(value.gui.density))
      || (value.gui.font_family !== undefined && !['accessible', 'system'].includes(value.gui.font_family))
      || !Number.isSafeInteger(value.gui.font_scale) || value.gui.font_scale < 80 || value.gui.font_scale > 140 || value.gui.font_scale % 10 !== 0
      || !Number.isSafeInteger(value.gui.conversation_width) || value.gui.conversation_width < 25 || value.gui.conversation_width > 100 || value.gui.conversation_width % 5 !== 0
      || (value.gui.roleplay_icon_size !== undefined && (!Number.isSafeInteger(value.gui.roleplay_icon_size)
        || value.gui.roleplay_icon_size < 24 || value.gui.roleplay_icon_size > 128 || value.gui.roleplay_icon_size % 8 !== 0))
      || typeof value.gui.reduce_motion !== 'boolean' || typeof value.gui.auto_scroll !== 'boolean'
      || typeof value.gui.background_image !== 'string' || !/^(?:[a-f0-9]{64})?$/u.test(value.gui.background_image)
      || !Array.isArray(value.gui.background_folders) || value.gui.background_folders.length > 32
      || !value.gui.background_folders.every((folder) => typeof folder === 'string' && folder.length > 0 && folder.length <= 4096)
      || !Number.isSafeInteger(value.gui.panel_opacity) || value.gui.panel_opacity < 0 || value.gui.panel_opacity > 100
      || !Number.isSafeInteger(value.gui.panel_blur) || value.gui.panel_blur < 0 || value.gui.panel_blur > 30
      || typeof value.gui.panel_blur_disabled !== 'boolean'
      || !record(value.gui) || !Number.isSafeInteger(value.gui.recent_sessions_max)
      || value.gui.recent_sessions_max < 0) return false;
  const compression = value.context_compression;
  if (!record(compression) || typeof compression.enabled !== 'boolean') return false;
  if (compression.enabled && (!Number.isSafeInteger(compression.trigger_tokens) || compression.trigger_tokens < 1
      || !Number.isSafeInteger(compression.target_tokens) || compression.target_tokens < 1
      || typeof compression.role !== 'string' || !compression.role.trim())) return false;
  if (!record(value.integrations) || !record(value.integrations.web_search) || typeof value.integrations.web_search.enabled !== 'boolean'
      || typeof value.integrations.web_search.endpoint !== 'string' || !Number.isSafeInteger(value.integrations.web_search.maximum_results)
      || value.integrations.web_search.maximum_results < 1 || value.integrations.web_search.maximum_results > 20) return false;
  try {
    validateMcpServerCatalog(value.integrations.mcp_servers);
    validateOpenApiServerCatalog(value.integrations.openapi_servers);
  } catch { return false; }
  return validateKoboldSettings(value.koboldcpp, validateParameters);
}

function validateKoboldSettings(value, validateParameters) {
  const { server, paths, startup_parameters: startupParameters, request_parameters: parameters } = value;
  if (!record(server) || server.host !== '127.0.0.1'
      || !Number.isSafeInteger(server.port) || server.port < 1 || server.port > 65535
      || typeof server.generate_path !== 'string' || !server.generate_path.startsWith('/')
      || typeof server.protocol !== 'string' || !server.protocol.trim()
      || !Array.isArray(server.input_media_types)
      || server.input_media_types.some((type) => !['image', 'audio'].includes(type))) return false;
  if (!record(paths) || ['install_directory', 'model_file', 'transcription_model_file',
    'embedding_model_file', 'executable'].some((name) => typeof paths[name] !== 'string')) return false;
  for (const key of ['model_directories', 'transcription_model_directories', 'embedding_model_directories']) {
    if (Object.hasOwn(paths, key) && (!Array.isArray(paths[key]) || paths[key].length > 64
        || paths[key].some((directory) => typeof directory !== 'string' || !directory.trim())
        || new Set(paths[key]).size !== paths[key].length)) return false;
  }
  if (!Array.isArray(startupParameters) || startupParameters.some((item) => !record(item)
      || typeof item.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/u.test(item.name)
      || isManagedKoboldCppFlag(item.name)
      || (Object.hasOwn(item, 'value') && !['string', 'number', 'boolean'].includes(typeof item.value)))) return false;
  if (!record(parameters) || !Number.isSafeInteger(parameters.context_size) || parameters.context_size < 1
      || !Array.isArray(parameters.stop) || parameters.stop.some((item) => typeof item !== 'string')) return false;
  if (Object.values(parameters).some((item) => typeof item === 'number' && !Number.isFinite(item))) return false;
  if (typeof validateParameters === 'function') {
    try { validateParameters(parameters); } catch { return false; }
  }
  if (typeof value.thinking_enabled !== 'boolean' || typeof value.release_tag !== 'string'
      || typeof value.sha256 !== 'string' || (value.sha256 && !/^[a-f0-9]{64}$/iu.test(value.sha256))) return false;
  if (Array.isArray(value.connection_profiles)) {
    if (value.connection_profiles.length < 1 || value.connection_profiles.length > 64
        || value.connection_profiles.some((profile) => !record(profile)
          || typeof profile.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(profile.id)
          || typeof profile.name !== 'string' || !profile.name.trim() || profile.name.length > 80
          || typeof profile.host !== 'string' || !profile.host.trim() || !Number.isSafeInteger(profile.port)
          || profile.port < 1 || profile.port > 65535 || typeof profile.generate_path !== 'string'
          || !profile.generate_path.startsWith('/') || !Array.isArray(profile.input_media_types)
          || profile.input_media_types.some((type) => !['image', 'audio'].includes(type)))) return false;
    const ids = value.connection_profiles.map((profile) => profile.id.toLowerCase());
    if (new Set(ids).size !== ids.length || !ids.includes(value.active_connection_profile_id?.toLowerCase())) return false;
  }
  return true;
}

export function validateJsonRepairSettingsDocument(kind, value, seed, { validateParameters } = {}) {
  if (!['config', 'kobold_settings'].includes(kind) || !matchesSeedShape(seed, value)) return false;
  if (kind === 'config') return validateConfig(value, validateParameters);
  return validateKoboldSettings(value, validateParameters);
}
