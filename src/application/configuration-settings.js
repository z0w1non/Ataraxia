import { MODEL_REQUEST_PARAMETER_RULES, validateModelRequestParameters } from '../domain/model-request-parameters.js';
import { isManagedKoboldCppFlag } from '../domain/koboldcpp-launch.js';
import { WORKSPACE_COMMAND_SHORTCUTS } from '../domain/workspace-command-search.js';
import { isValidMediaModelDirectories } from '../domain/media-model-directories.js';
import { isValidLlamaCppStartupParameters } from '../domain/llama-cpp-startup-parameters.js';

function clone(value) { return structuredClone(value); }

function collectLeaves(value, prefix = '', output = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === 'object' && !Array.isArray(child)) collectLeaves(child, path, output);
    else output.set(path, child);
  }
  return output;
}

function setPath(target, path, value) {
  const segments = path.split('.');
  let current = target;
  for (const segment of segments.slice(0, -1)) current = current[segment];
  current[segments.at(-1)] = value;
}

function isValidKoboldCppStartupParameters(value) {
  if (!Array.isArray(value) || value.length > 128) return false;
  const names = new Set();
  return value.every((parameter) => {
    if (!parameter || typeof parameter !== 'object' || Array.isArray(parameter)
        || typeof parameter.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/u.test(parameter.name)
        || isManagedKoboldCppFlag(parameter.name) || names.has(parameter.name.toLowerCase())) return false;
    names.add(parameter.name.toLowerCase());
    if (!Object.hasOwn(parameter, 'value')) return Object.keys(parameter).every((key) => key === 'name');
    return Object.keys(parameter).every((key) => key === 'name' || key === 'value')
      && ['string', 'number', 'boolean'].includes(typeof parameter.value)
      && (typeof parameter.value !== 'number' || Number.isFinite(parameter.value))
      && (typeof parameter.value !== 'string' || parameter.value.length <= 4096);
  });
}

export function mergeApplicationConfig(defaults, saved) {
  if (!defaults || typeof defaults !== 'object' || Array.isArray(defaults)) throw new TypeError('Configuration defaults must be an object.');
  const source = saved && typeof saved === 'object' && !Array.isArray(saved) ? clone(saved) : {};
  const moveLegacy = (oldPath, newPath) => {
    const oldParts = oldPath.split('.');
    const newParts = newPath.split('.');
    let oldParent = source;
    for (const key of oldParts.slice(0, -1)) oldParent = oldParent?.[key];
    const oldKey = oldParts.at(-1);
    if (!oldParent || !Object.hasOwn(oldParent, oldKey)) return;
    const value = oldParent[oldKey];
    let newParent = source;
    for (const key of newParts.slice(0, -1)) newParent = newParent[key] ??= {};
    const newKey = newParts.at(-1);
    if (!Object.hasOwn(newParent, newKey)) newParent[newKey] = value;
    if (oldParts.length === 1) delete source[oldKey];
    else { oldParent = source; for (const key of oldParts.slice(0, -1)) oldParent = oldParent[key]; delete oldParent[oldKey]; }
  };
  for (const [oldKey, newKey] of [['gui_theme', 'gui.theme'], ['gui_font_scale', 'gui.font_scale'],
    ['gui_conversation_width','gui.conversation_width'], ['gui_reduce_motion','gui.reduce_motion'],
    ['gui_auto_scroll','gui.auto_scroll'], ['web_search','integrations.web_search'],
    ['mcp_servers','integrations.mcp_servers'], ['openapi_servers','integrations.openapi_servers']]) moveLegacy(oldKey, newKey);
  const merge = (base, override) => {
    const result = clone(base);
    for (const [key, value] of Object.entries(override)) {
      result[key] = value && typeof value === 'object' && !Array.isArray(value)
        && result[key] && typeof result[key] === 'object' && !Array.isArray(result[key])
        ? merge(result[key], value) : clone(value);
    }
    return result;
  };
  return merge(defaults, source);
}

export function createConfigurationSettings({ initial, defaults, save, readCurrent, apply = () => {},
  validateModelStorageDirectory = () => true } = {}) {
  if (!initial || typeof initial !== 'object' || Array.isArray(initial)
      || !defaults || typeof defaults !== 'object' || Array.isArray(defaults) || typeof save !== 'function') {
    throw new TypeError('Configuration settings require object values and a save port.');
  }
  const dedicatedSections = new Set(['role_contracts', 'agent_harness', 'gui_themes', 'model_parameter_presets']);
  const schema = collectLeaves(Object.fromEntries(Object.entries(defaults).filter(([key]) => !dedicatedSections.has(key))));
  let current = clone(initial);
  let writes = Promise.resolve();
  function enqueueUpdate(transform, allowUnchanged = false) {
    if (typeof transform !== 'function') throw new TypeError('Configuration update requires a transform.');
    const operation = writes.then(async () => {
      const previous = clone(typeof readCurrent === 'function' ? readCurrent() : current);
      const candidate = transform(previous);
      if (allowUnchanged && candidate === undefined) return clone(previous);
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) throw new TypeError('Configuration must be an object.');
      await save(candidate);
      current = clone(candidate);
      apply(clone(candidate));
      return clone(current);
    });
    writes = operation.catch(() => undefined);
    return operation;
  }
  function update(transform) { return enqueueUpdate(transform); }
  function validateValue(path, value) {
      if (typeof path !== 'string' || !schema.has(path)) throw new TypeError(`Configuration path is unsupported: ${path}`);
      const expected = schema.get(path);
      const modelParameter = path.startsWith('koboldcpp.request_parameters.')
        ? path.slice('koboldcpp.request_parameters.'.length) : null;
      const hasModelRule = modelParameter !== null && Object.hasOwn(MODEL_REQUEST_PARAMETER_RULES, modelParameter);
      if (hasModelRule) validateModelRequestParameters({ [modelParameter]: value });
      if (Array.isArray(expected) && !['koboldcpp.startup_parameters', 'llama_cpp.startup_parameters', 'media_model_directories', 'media_model_search_directories'].includes(path)) {
        throw new TypeError(`Configuration path requires its dedicated settings editor: ${path}`);
      }
      const valid = ['media_model_directories', 'media_model_search_directories'].includes(path) ? isValidMediaModelDirectories(value)
        : path === 'llama_cpp.startup_parameters' ? isValidLlamaCppStartupParameters(value)
        : Array.isArray(expected) ? isValidKoboldCppStartupParameters(value)
        : expected === null ? value === null
        : typeof expected === 'number' ? Number.isFinite(value) && (hasModelRule || !Number.isInteger(expected) || Number.isSafeInteger(value))
          : typeof expected === typeof value;
      if (!valid || (typeof value === 'number' && value < 0 && !hasModelRule && !(path === 'json_retry_limit' && value === -1))
          || (['context_compression.trigger_tokens', 'context_compression.target_tokens',
            'workflow_budget.max_model_calls', 'workflow_budget.max_generated_tokens', 'workflow_budget.max_elapsed_ms',
            'workflow_settings.max_workflow_roles'].includes(path) && value < 1)) {
        throw new TypeError(`Configuration value is invalid for: ${path}`);
      }
      if ((path === 'media_resource_policy' && !['automatic', 'concurrent', 'generation_first', 'conversation_first', 'low_memory', 'manual'].includes(value))
          || (path === 'model_storage_directory' && !validateModelStorageDirectory(value))
          || (path === 'core_generation_policy' && !['structured', 'configured'].includes(value))
          || (path === 'api_type' && !['koboldcpp', 'llama-cpp'].includes(value))
          || (path === 'llama_cpp.build' && !['auto', 'cpu', 'vulkan'].includes(value))
          || (path === 'gui.density' && !['compact', 'standard', 'comfortable'].includes(value))
          || (path === 'gui.palette_shortcut' && !WORKSPACE_COMMAND_SHORTCUTS.includes(value))
          || (['gui.sidebar_width', 'gui.details_width'].includes(path) && (value < 240 || value > 480))
          || (path === 'gui.stream_interval_ms' && (value < 10 || value > 100 || value % 5 !== 0))
          || (path === 'gui.stream_fade_ms' && (value < 50 || value > 500 || value % 10 !== 0))
          || (path === 'koboldcpp.server.host' && value !== '127.0.0.1')
          || (path === 'llm_input_format' && !['json', 'markdown'].includes(value))
          || (path === 'interface_language' && !['Japanese', 'English'].includes(value))
          || (path === 'project_name' && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value))
          || (path === 'resources_user' && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(value))
          || (path === 'gui.recent_sessions_max' && value > 100)
          || (path === 'workflow_settings.max_workflow_roles' && value > 2147483647)
          || (path === 'json_indent' && value > 8)) throw new TypeError(`Configuration value is invalid for: ${path}`);
  }
  return Object.freeze({
    get() { return clone(typeof readCurrent === 'function' ? readCurrent() : current); },
    getDefault(path) {
      if (typeof path !== 'string' || !schema.has(path)) throw new TypeError('Configuration path is unsupported.');
      return clone(schema.get(path));
    },
    update,
    validateValue,
    async renameProjectReference(oldName, newName) {
      if (![oldName, newName].every((name) => typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/u.test(name))) {
        throw new TypeError('Project reference is invalid.');
      }
      return enqueueUpdate((candidate) => {
        if (typeof candidate.project_name !== 'string' || candidate.project_name.toLowerCase() !== oldName.toLowerCase()) return undefined;
        candidate.project_name = newName;
        return candidate;
      }, true);
    },
    async set(path, value) {
      validateValue(path, value);
      const requested = clone(value);
      return update((candidate) => { setPath(candidate, path, requested); return candidate; });
    },
    async setMany(changes) {
      if (!Array.isArray(changes) || !changes.length || changes.length > 64
          || new Set(changes.map(change => change?.path)).size !== changes.length) {
        throw new TypeError('Configuration changes are invalid.');
      }
      const requested = clone(changes);
      for (const { path, value } of requested) validateValue(path, value);
      return update(candidate => {
        for (const { path, value } of requested) setPath(candidate, path, value);
        return candidate;
      });
    },
    async resetBackendExecution(backend) {
      const paths = {
        koboldcpp: ['koboldcpp.paths.install_directory', 'koboldcpp.paths.executable', 'koboldcpp.startup_parameters'],
        'llama-cpp': ['llama_cpp.build', 'llama_cpp.executable', 'llama_cpp.startup_parameters'],
      }[backend];
      if (!Array.isArray(paths)) throw new TypeError('Unknown local backend.');
      return update(candidate => {
        for (const path of paths) setPath(candidate, path, clone(schema.get(path)));
        return candidate;
      });
    },
    async reset() {
      return update(() => clone(defaults));
    },
  });
}
