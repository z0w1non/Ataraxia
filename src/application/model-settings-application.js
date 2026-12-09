import { resolveKoboldCppModelFile } from '../domain/koboldcpp-model-file.js';
import path from 'node:path';

const profileIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const tokenResponseFields = new Set(['value', 'count', 'tokens']);
const tokenRequestFormats = new Set(['messages', 'lmstudio-sdk']);
const mediaTypes = new Set(['image', 'audio']);
const parameterRules = Object.freeze({
  context_size: { min: 1024, max: 16384, step: 256 },
  max_tokens: { min: 256, max: 16384, step: 256 },
  temperature: { min: 0, max: 2, step: 0.01 },
  top_p: { min: 0, max: 1, step: 0.01 },
  top_k: { min: 0, max: 200, step: 1 },
  presence_penalty: { min: -2, max: 2, step: 0.01 },
  frequency_penalty: { min: -2, max: 2, step: 0.01 },
  repetition_penalty: { min: 0, max: 2, step: 0.01 },
  seed: { min: -1, max: 2_147_483_647, step: 1 },
});

function isLoopback(host) {
  const normalized = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (normalized === 'localhost' || normalized.endsWith('.localhost') || normalized === '::1') return true;
  const parts = normalized.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part)
    && Number(part) <= 255) && Number(parts[0]) === 127;
}

function normalizeProfiles(settings) {
  if (settings.connection_profiles === undefined) {
    const server = settings.server;
    if (!server || typeof server !== 'object') throw new TypeError('A local model profile is required.');
    return [{ ...structuredClone(server), id: 'legacy-default', name: '既定のローカル接続' }];
  }
  if (!Array.isArray(settings.connection_profiles) || settings.connection_profiles.length < 1
      || settings.connection_profiles.length > 64) {
    throw new TypeError('Model connection profiles must contain between 1 and 64 entries.');
  }
  const ids = new Set();
  return settings.connection_profiles.map((profile) => {
    const normalized = normalizeProfile(profile);
    if (ids.has(normalized.id)) throw new TypeError('Model profile IDs must be unique.');
    ids.add(normalized.id);
    return normalized;
  });
}

function safeEndpointPath(value, label) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')
      || value.split('/').some((part) => part === '..') || /[\r\n\0]/.test(value)
      || !/^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/.test(value)) {
    throw new TypeError(`Model profile ${label} is invalid.`);
  }
}

function normalizeProfile(profile) {
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    throw new TypeError('Model profile must be an object.');
  }
  const normalized = {
    ...structuredClone(profile),
    protocol: profile.protocol ?? 'koboldcpp',
    generate_path: profile.generate_path ?? '/v1/chat/completions',
    model_id: profile.model_id ?? '',
    token_count_path: profile.token_count_path ?? '/api/extra/tokencount',
    token_count_request_format: profile.token_count_request_format ?? 'messages',
    token_count_response_field: profile.token_count_response_field ?? 'value',
    embedding_model_id: profile.embedding_model_id ?? '',
    embedding_path: profile.embedding_path ?? '/v1/embeddings',
    input_media_types: profile.input_media_types ?? [],
  };
  if (typeof normalized.id !== 'string' || !profileIdPattern.test(normalized.id)
      || typeof normalized.name !== 'string' || !normalized.name.trim()
      || normalized.name.trim().length > 64 || typeof normalized.host !== 'string'
      || !isLoopback(normalized.host) || !Number.isSafeInteger(normalized.port)
      || normalized.port < 1 || normalized.port > 65_535
      || !['koboldcpp', 'openai-chat-completions'].includes(normalized.protocol)
      || typeof normalized.model_id !== 'string' || normalized.model_id.length > 256
      || /[\u0000-\u001f\u007f]/u.test(normalized.model_id)
      || typeof normalized.embedding_model_id !== 'string' || normalized.embedding_model_id.length > 256
      || /[\u0000-\u001f\u007f]/u.test(normalized.embedding_model_id)) {
    throw new TypeError('Model profile ID, name, loopback host, port, protocol, or model ID is invalid.');
  }
  safeEndpointPath(normalized.generate_path, 'completion path');
  safeEndpointPath(normalized.token_count_path, 'tokenizer path');
  safeEndpointPath(normalized.embedding_path, 'embedding path');
  if (!tokenRequestFormats.has(normalized.token_count_request_format)
      || !tokenResponseFields.has(normalized.token_count_response_field)) {
    throw new TypeError('Model profile tokenizer contract is invalid.');
  }
  if (normalized.token_count_request_format === 'lmstudio-sdk'
      && (normalized.protocol !== 'openai-chat-completions' || !normalized.model_id)) {
    throw new TypeError('The LM Studio tokenizer contract requires an OpenAI profile and model ID.');
  }
  if (!Array.isArray(normalized.input_media_types)
      || normalized.input_media_types.some((type) => !mediaTypes.has(type))
      || new Set(normalized.input_media_types).size !== normalized.input_media_types.length) {
    throw new TypeError('Model profile media capabilities are invalid.');
  }
  normalized.name = normalized.name.trim();
  return normalized;
}

export function validateModelRequestParameters(parameters) {
  if (parameters === null || typeof parameters !== 'object' || Array.isArray(parameters)) {
    throw new TypeError('Model request parameters must be an object.');
  }
  for (const [name, value] of Object.entries(parameters)) {
    if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name)
        || !(value === null || ['string', 'number', 'boolean'].includes(typeof value)
          || (name === 'stop' && Array.isArray(value) && value.every((item) => typeof item === 'string')))) {
      throw new TypeError('Model request parameter values must be scalar or a string stop array.');
    }
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw new TypeError('Model request parameter numbers must be finite.');
    }
    const rule = parameterRules[name];
    if (rule) {
      if (typeof value !== 'number' || value < rule.min || value > rule.max
          || (rule.step === 1 && !Number.isInteger(value))
          || Math.abs((value - rule.min) / rule.step
            - Math.round((value - rule.min) / rule.step)) > 0.000001) {
        throw new RangeError(`Model parameter ${name} is outside its supported range or step.`);
      }
    }
  }
  return structuredClone(parameters);
}

export function createModelSettingsApplication({ settings, resolveCompletionConfig, saveSettings, createId, diagnoseProfile, chooseModelFile, inspectModelFile, resolveModelDirectory, listModelFiles } = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)
      || typeof resolveCompletionConfig !== 'function'
      || typeof saveSettings !== 'function' || typeof createId !== 'function') {
    throw new TypeError('Model settings application requires current settings and validation/save ports.');
  }
  let current = structuredClone(settings);
  let queue = Promise.resolve();

  function resolveState(candidate) {
    const profiles = normalizeProfiles(candidate);
    const activeId = candidate.active_connection_profile_id ?? profiles[0].id;
    if (typeof activeId !== 'string' || !profiles.some((profile) => profile.id === activeId)) {
      throw new TypeError('Active profile is missing.');
    }
    for (const profile of profiles) {
      resolveCompletionConfig({
        ...candidate, connection_profiles: profiles, active_connection_profile_id: profile.id,
      });
    }
    if (typeof candidate.thinking_enabled !== 'boolean') {
      throw new TypeError('Thinking mode setting must be a boolean.');
    }
    const requestParameters = validateModelRequestParameters(candidate.request_parameters ?? {});
    return { profiles, activeId, requestParameters };
  }

  function getSettings() {
    const state = resolveState(current);
    const visibleProfiles = state.profiles.map(({
      id, name, host, port, protocol, generate_path, model_id, token_count_path,
      token_count_request_format, token_count_response_field, embedding_model_id,
      embedding_path, input_media_types,
    }) => ({
      id, name, host, port, protocol, generate_path, model_id, token_count_path,
      token_count_request_format, token_count_response_field, embedding_model_id,
      embedding_path, input_media_types,
    }));
    return structuredClone({
      active_connection_profile_id: state.activeId,
      connection_profiles: visibleProfiles,
      thinking_enabled: current.thinking_enabled,
      request_parameters: state.requestParameters,
      model_directory: current.paths?.model_directory ?? '',
      model_file: current.paths?.model_file ?? '',
      transcription_model_file: current.paths?.transcription_model_file ?? '',
      embedding_model_file: current.paths?.embedding_model_file ?? '',
    });
  }

  function getCompletionConfig() {
    resolveState(current);
    return resolveCompletionConfig(current);
  }

  async function testConnection(profileId) {
    if (typeof diagnoseProfile !== 'function') throw new TypeError('Model diagnostic port is unavailable.');
    if (typeof profileId !== 'string') throw new TypeError('Model profile ID is required.');
    const profile = resolveState(current).profiles.find((entry) => entry.id === profileId);
    if (!profile) throw new RangeError('Model profile does not exist.');
    const result = await diagnoseProfile(structuredClone(profile));
    if (!result || result.success !== true || !['koboldcpp', 'openai-chat-completions'].includes(result.protocol)
        || !Number.isSafeInteger(result.model_count)
        || result.model_count < 1 || typeof result.model_available !== 'boolean'
        || !Number.isSafeInteger(result.token_count) || result.token_count < 0
        || typeof result.model_id !== 'string' || result.model_id.length > 128
        || typeof result.embedding_model_id !== 'string' || result.embedding_model_id.length > 128) {
      throw new TypeError('Model diagnostic port returned an invalid result.');
    }
    return {
      success: true, protocol: result.protocol, model_count: result.model_count,
      model_available: result.model_available, model_id: result.model_id,
      token_count: result.token_count, embedding_model_id: result.embedding_model_id,
    };
  }

  function commit(update) {
    const operation = queue.then(async () => {
      const candidate = update(structuredClone(current));
      resolveState(candidate);
      await saveSettings(structuredClone(candidate));
      current = candidate;
      return getSettings();
    });
    queue = operation.catch(() => undefined);
    return operation;
  }

  async function selectModelFile(kind = 'main') {
    if (typeof chooseModelFile !== 'function' || typeof inspectModelFile !== 'function') {
      throw new TypeError('KoboldCpp model file selection ports are unavailable.');
    }
    const selectedPath = await chooseModelFile(structuredClone(current), kind);
    if (selectedPath === null || selectedPath === undefined) return { status: 'cancelled' };
    return applyModelFileSelection(kind, selectedPath);
  }

  async function applyModelFileSelection(kind, selectedPath) {
    if (typeof inspectModelFile !== 'function') throw new TypeError('KoboldCpp model file inspection port is unavailable.');
    const configuredDirectory = current.paths?.model_directory;
    const sharedDirectory = typeof resolveModelDirectory === 'function'
      ? resolveModelDirectory(structuredClone(current)) : configuredDirectory;
    if (kind !== 'main' && (typeof sharedDirectory !== 'string' || !path.isAbsolute(sharedDirectory))) {
      throw new TypeError('KoboldCpp companion model shared directory cannot be resolved.');
    }
    const selection = resolveKoboldCppModelFile(selectedPath, {
      kind, modelDirectory: typeof sharedDirectory === 'string' && path.isAbsolute(sharedDirectory) ? sharedDirectory : undefined,
    });
    if (kind === 'main') {
      const oldDirectory = sharedDirectory;
      const comparableOld = typeof oldDirectory === 'string' && path.isAbsolute(oldDirectory)
        ? path.resolve(oldDirectory) : null;
      const sameDirectory = comparableOld && (process.platform === 'win32'
        ? comparableOld.toLowerCase() === selection.modelDirectory.toLowerCase()
        : comparableOld === selection.modelDirectory);
      if (comparableOld && !sameDirectory) {
        for (const field of ['transcription_model_file', 'embedding_model_file']) {
          const companion = current.paths?.[field];
          if (typeof companion !== 'string' || !companion) continue;
          const companionPath = path.resolve(selection.modelDirectory, companion);
          let companionInfo;
          try { companionInfo = await inspectModelFile(companionPath); }
          catch { throw new TypeError(`Configured KoboldCpp companion model ${field} is unavailable in the selected model directory.`); }
          if (!companionInfo || companionInfo.regularFile !== true
              || companionInfo.symbolicLink === true || companionInfo.reparsePoint === true) {
            throw new TypeError(`Configured KoboldCpp companion model ${field} is unavailable in the selected model directory.`);
          }
        }
      }
    }
    const info = await inspectModelFile(selection.absolutePath);
    if (!info || info.regularFile !== true) throw new TypeError('Selected KoboldCpp model must be a regular file.');
    if (info.symbolicLink === true || info.reparsePoint === true) throw new TypeError('Selected KoboldCpp model cannot be a symbolic link or reparse point.');
    await commit((candidate) => {
      if (!candidate.paths || typeof candidate.paths !== 'object' || Array.isArray(candidate.paths)) {
        throw new TypeError('KoboldCpp paths settings are missing.');
      }
      if (kind === 'main') {
        candidate.paths.model_directory = selection.modelDirectory;
        candidate.paths.model_file = selection.modelFile;
      } else {
        candidate.paths[selection.settingsField] = selection.modelFile;
      }
      return candidate;
    });
    return { status: 'selected', kind, modelDirectory: selection.modelDirectory, modelFile: selection.modelFile };
  }

  async function selectInstalledModelFile(kind, selectedPath) {
    if (typeof selectedPath === 'string' && selectedPath === '' && ['transcription', 'embedding'].includes(kind)) {
      const field = kind === 'transcription' ? 'transcription_model_file' : 'embedding_model_file';
      await commit((candidate) => {
        if (!candidate.paths || typeof candidate.paths !== 'object' || Array.isArray(candidate.paths)) {
          throw new TypeError('KoboldCpp paths settings are missing.');
        }
        candidate.paths[field] = '';
        return candidate;
      });
      return { status: 'cleared', kind };
    }
    if (typeof selectedPath !== 'string' || !path.isAbsolute(selectedPath)) {
      throw new TypeError('Installed model selection requires an absolute path.');
    }
    const available = await listInstalledModelFiles(kind);
    const requested = path.resolve(selectedPath);
    const existsInInventory = available.some((entry) => process.platform === 'win32'
      ? entry.path.toLowerCase() === requested.toLowerCase() : entry.path === requested);
    if (!existsInInventory) throw new RangeError('Selected model is no longer present in the configured model inventory.');
    return applyModelFileSelection(kind, selectedPath);
  }

  async function listInstalledModelFiles(kind = 'main') {
    if (typeof listModelFiles !== 'function') throw new TypeError('KoboldCpp model inventory port is unavailable.');
    const extensions = kind === 'main' || kind === 'embedding' ? ['.gguf']
      : kind === 'transcription' ? ['.bin', '.gguf'] : null;
    if (!extensions) throw new TypeError('KoboldCpp model inventory kind is invalid.');
    const directory = typeof resolveModelDirectory === 'function'
      ? resolveModelDirectory(structuredClone(current)) : current.paths?.model_directory;
    if (typeof directory !== 'string' || !path.isAbsolute(directory)) throw new TypeError('KoboldCpp model directory cannot be resolved.');
    const entries = await listModelFiles(directory, extensions);
    if (!Array.isArray(entries) || entries.length > 4096) throw new TypeError('KoboldCpp model inventory is invalid or exceeds 4096 files.');
    const root = path.resolve(directory);
    return entries.map((entry) => {
      if (!entry || typeof entry.name !== 'string' || typeof entry.path !== 'string'
          || path.isAbsolute(entry.name) || entry.name.split(/[\\/]/u).some((part) => !part || part === '.' || part === '..')) {
        throw new TypeError('KoboldCpp model inventory entry is invalid.');
      }
      const absolutePath = path.resolve(entry.path);
      const relativePath = path.relative(root, absolutePath);
      if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${path.sep}`) || path.isAbsolute(relativePath)
          || relativePath.split(path.sep).join('/') !== entry.name || !extensions.includes(path.extname(entry.name).toLowerCase())) {
        throw new TypeError('KoboldCpp model inventory entry escapes its configured directory.');
      }
      return { name: entry.name, path: absolutePath };
    });
  }

  function updateSettings(input) {
    const requested = structuredClone(input);
    return commit((candidate) => {
      if (!requested || typeof requested !== 'object' || Array.isArray(requested)
          || typeof requested.active_connection_profile_id !== 'string'
          || typeof requested.thinking_enabled !== 'boolean') {
        throw new TypeError('Active profile and thinking mode are required.');
      }
      candidate.connection_profiles = normalizeProfiles(candidate);
      candidate.active_connection_profile_id = requested.active_connection_profile_id;
      candidate.thinking_enabled = requested.thinking_enabled;
      candidate.request_parameters = validateModelRequestParameters(requested.request_parameters);
      return candidate;
    });
  }

  function createProfile(input) {
    const requested = structuredClone(input);
    return commit((candidate) => {
      if (!requested || typeof requested !== 'object' || Array.isArray(requested)
          || Object.hasOwn(requested, 'id')) {
        throw new TypeError('New model profile data is invalid.');
      }
      const id = createId();
      if (typeof id !== 'string' || !profileIdPattern.test(id)) throw new TypeError('Model profile ID provider returned an invalid ID.');
      const profiles = normalizeProfiles(candidate);
      if (profiles.length >= 64) throw new RangeError('Model profile limit is 64.');
      candidate.connection_profiles = [...profiles, normalizeProfile({ ...requested, id })];
      return candidate;
    });
  }

  function updateProfile(input) {
    const requested = structuredClone(input);
    return commit((candidate) => {
      if (!requested || typeof requested !== 'object' || Array.isArray(requested)
          || typeof requested.id !== 'string') throw new TypeError('Model profile update is invalid.');
      const profiles = normalizeProfiles(candidate);
      const index = profiles.findIndex((profile) => profile.id === requested.id);
      if (index < 0) throw new RangeError('Model profile does not exist.');
      profiles[index] = normalizeProfile({ ...profiles[index], ...requested });
      candidate.connection_profiles = profiles;
      return candidate;
    });
  }

  function deleteProfile(profileId) {
    return commit((candidate) => {
      if (typeof profileId !== 'string') throw new TypeError('Model profile ID is required.');
      const profiles = normalizeProfiles(candidate);
      const index = profiles.findIndex((profile) => profile.id === profileId);
      if (index < 0) throw new RangeError('Model profile does not exist.');
      if (profiles.length === 1) throw new RangeError('The last model profile cannot be deleted.');
      profiles.splice(index, 1);
      candidate.connection_profiles = profiles;
      if (candidate.active_connection_profile_id === profileId) {
        candidate.active_connection_profile_id = profiles[0].id;
      }
      return candidate;
    });
  }

  resolveState(current);
  return Object.freeze({ getSettings, getCompletionConfig, updateSettings, createProfile, updateProfile, deleteProfile, testConnection, selectModelFile, selectInstalledModelFile, listInstalledModelFiles });
}
