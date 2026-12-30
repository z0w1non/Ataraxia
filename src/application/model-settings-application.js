import { resolveKoboldCppModelFile } from '../domain/koboldcpp-model-file.js';
import { modelDirectoryKinds, getModelDirectoryKind, validateModelDirectories, isModelInsideDirectory,
  resolveConfiguredModelPath } from '../domain/koboldcpp-model-directories.js';
import { validateModelRequestParameters } from '../domain/model-request-parameters.js';
import { includeMissingBackendProfiles, resolveLocalBackend, resolveProfileBackend } from '../domain/default-connection-profiles.js';

export { validateModelRequestParameters };

const profileIdPattern = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const tokenResponseFields = new Set(['value', 'count', 'tokens']);
const tokenRequestFormats = new Set(['messages', 'lmstudio-sdk', 'llama-cpp']);
const mediaTypes = new Set(['image', 'audio']);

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
    return [normalizeProfile({ ...structuredClone(server), id: 'legacy-default', name: '既定のローカル接続' })];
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
    local_backend: resolveProfileBackend({ ...profile, protocol: profile.protocol ?? 'koboldcpp' }),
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
      || /[\s\u0000-\u001f\u007f]/u.test(normalized.model_id)
      || typeof normalized.embedding_model_id !== 'string' || normalized.embedding_model_id.length > 256
      || /[\s\u0000-\u001f\u007f]/u.test(normalized.embedding_model_id)) {
    throw new TypeError('Model profile ID, name, loopback host, port, protocol, or model ID is invalid.');
  }
  safeEndpointPath(normalized.generate_path, 'completion path');
  safeEndpointPath(normalized.token_count_path, 'tokenizer path');
  safeEndpointPath(normalized.embedding_path, 'embedding path');
  if (!['koboldcpp', 'llama-cpp', 'external'].includes(normalized.local_backend)
      || (normalized.local_backend === 'koboldcpp' && normalized.protocol !== 'koboldcpp')
      || (normalized.local_backend === 'llama-cpp' && normalized.protocol !== 'openai-chat-completions')) {
    throw new TypeError('Model profile local backend is invalid for its protocol.');
  }
  if (!tokenRequestFormats.has(normalized.token_count_request_format)
      || !tokenResponseFields.has(normalized.token_count_response_field)) {
    throw new TypeError('Model profile tokenizer contract is invalid.');
  }
  if (normalized.token_count_request_format === 'lmstudio-sdk'
      && (normalized.protocol !== 'openai-chat-completions' || !normalized.model_id)) {
    throw new TypeError('The LM Studio tokenizer contract requires an OpenAI profile and model ID.');
  }
  if (normalized.token_count_request_format === 'llama-cpp'
      && (normalized.protocol !== 'openai-chat-completions' || normalized.token_count_path !== '/tokenize'
        || normalized.token_count_response_field !== 'tokens')) {
    throw new TypeError('llama.cpp requires OpenAI protocol, /tokenize and tokens.');
  }
  if (!Array.isArray(normalized.input_media_types)
      || normalized.input_media_types.some((type) => !mediaTypes.has(type))
      || new Set(normalized.input_media_types).size !== normalized.input_media_types.length) {
    throw new TypeError('Model profile media capabilities are invalid.');
  }
  normalized.name = normalized.name.trim();
  return normalized;
}

export function createModelSettingsApplication({ settings, resolveCompletionConfig, saveSettings, createId, diagnoseProfile, probeAvailability, chooseModelFile,
  inspectModelFile, resolveModelDirectory, listModelFiles, chooseModelDirectory, inspectModelDirectory,
  pathApi, pathsEqual, onEmbeddingProfileChanged, beforeBackendChange, defaultConnectionProfiles = [], includeBackendDefaults = false } = {}) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)
      || typeof resolveCompletionConfig !== 'function'
      || !pathApi || typeof pathApi.resolve !== 'function' || typeof pathApi.isAbsolute !== 'function'
      || typeof pathApi.relative !== 'function' || typeof pathApi.extname !== 'function'
      || typeof pathApi.basename !== 'function'
      || typeof pathApi.sep !== 'string'
      || typeof saveSettings !== 'function' || typeof createId !== 'function'
      || (onEmbeddingProfileChanged !== undefined && typeof onEmbeddingProfileChanged !== 'function')) {
    throw new TypeError('Model settings application requires current settings and validation/save ports.');
  }
  const arePathsEqual = pathsEqual ?? ((left, right) => pathApi.resolve(left) === pathApi.resolve(right));
  let current = includeBackendDefaults ? includeMissingBackendProfiles(structuredClone(settings), defaultConnectionProfiles) : structuredClone(settings);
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

  function getActiveProfile() {
    const profiles = normalizeProfiles(current);
    return structuredClone(profiles.find(profile => profile.id === (current.active_connection_profile_id ?? profiles[0].id)) ?? null);
  }

  function getSettings() {
    const state = resolveState(current);
    const visibleProfiles = state.profiles.map(({
      id, name, host, port, protocol, local_backend, generate_path, model_id, token_count_path,
      token_count_request_format, token_count_response_field, embedding_model_id,
      embedding_path, input_media_types,
    }) => ({
      id, name, host, port, protocol, local_backend, generate_path, model_id, token_count_path,
      token_count_request_format, token_count_response_field, embedding_model_id,
      embedding_path, input_media_types,
    }));
    return structuredClone({
      active_connection_profile_id: state.activeId,
      connection_profiles: visibleProfiles,
      default_connection_profiles: defaultConnectionProfiles,
      thinking_enabled: current.thinking_enabled,
      request_parameters: state.requestParameters,
      model_directory: (typeof resolveModelDirectory === 'function'
        ? resolveModelDirectory(structuredClone(current)) : current.paths?.model_directory) ?? '',
      model_file: current.paths?.model_file ?? '',
      transcription_model_file: current.paths?.transcription_model_file ?? '',
      embedding_model_file: current.paths?.embedding_model_file ?? '',
      ...Object.fromEntries(Object.values(modelDirectoryKinds).filter(({ directories }) => Object.hasOwn(current.paths ?? {}, directories))
        .map(({ directories }) => [directories, validateModelDirectories(current.paths[directories], pathApi)])),
    });
  }

  function syncLegacyServerFallback(candidate, state) {
    if (!candidate.server || typeof candidate.server !== 'object' || Array.isArray(candidate.server)) return;
    const active = state.profiles.find((profile) => profile.id === state.activeId);
    if (!active) return;
    const fields = ['host', 'port', 'generate_path', 'protocol', 'local_backend', 'model_id', 'token_count_path',
      'token_count_request_format', 'token_count_response_field', 'embedding_model_id', 'embedding_path', 'input_media_types'];
    candidate.server = { ...candidate.server,
      ...Object.fromEntries(fields.map((field) => [field, structuredClone(active[field])])) };
  }

  function getCompletionConfig() {
    resolveState(current);
    return resolveCompletionConfig(current);
  }

  async function isModelAvailable() {
    if (typeof probeAvailability !== 'function') return false;
    try { return await probeAvailability(getCompletionConfig()) === true; }
    catch { return false; }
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
      const embeddingIdentity = (state) => {
        const profile = state.profiles.find((entry) => entry.id === state.activeId);
        return profile.embedding_model_id ? { host: profile.host, port: profile.port,
          embedding_path: profile.embedding_path, embedding_model_id: profile.embedding_model_id } : null;
      };
      const previous = embeddingIdentity(resolveState(current));
      const candidate = update(structuredClone(current));
      const state = resolveState(candidate);
      const next = embeddingIdentity(state);
      syncLegacyServerFallback(candidate, state);
      const previousState = resolveState(current);
      const previousProfile = previousState.profiles.find(profile => profile.id === previousState.activeId);
      const nextProfile = state.profiles.find(profile => profile.id === state.activeId);
      const previousBackend = resolveLocalBackend(previousProfile);
      const nextBackend = resolveLocalBackend(nextProfile);
      if (beforeBackendChange && (previousBackend !== nextBackend
          || (previousBackend && JSON.stringify(previousProfile) !== JSON.stringify(nextProfile)))) {
        await beforeBackendChange({ previous: previousBackend, next: nextBackend });
      }
      await saveSettings(structuredClone(candidate));
      current = candidate;
      if (JSON.stringify(previous) !== JSON.stringify(next) && onEmbeddingProfileChanged) {
        try { await onEmbeddingProfileChanged({ previous, current: next }); }
        catch { /* 保存済み設定を通知失敗で未保存扱いにしない。 */ }
      }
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
    const contract = getModelDirectoryKind(kind);
    if (Object.hasOwn(current.paths ?? {}, contract.directories)) {
      const absolutePath = resolveConfiguredModelPath(selectedPath, current.paths[contract.directories], pathApi);
      if (!contract.extensions.includes(pathApi.extname(absolutePath).toLowerCase())) throw new TypeError('Unsupported model extension.');
      const info = await inspectModelFile(absolutePath);
      if (!info?.regularFile || info.symbolicLink || info.reparsePoint) throw new TypeError('Selected model must be a regular file.');
      await commit((candidate) => {
        candidate.paths[contract.file] = absolutePath;
        return candidate;
      });
      return { status: 'selected', kind, modelFile: absolutePath };
    }
    const configuredDirectory = current.paths?.model_directory;
    const sharedDirectory = typeof resolveModelDirectory === 'function'
      ? resolveModelDirectory(structuredClone(current)) : configuredDirectory;
    if (typeof resolveModelDirectory === 'function' && (!sharedDirectory || !pathApi.isAbsolute(sharedDirectory))) {
      throw new TypeError('Model storage directory must be an absolute path.');
    }
    if (kind !== 'main' && (typeof sharedDirectory !== 'string' || !pathApi.isAbsolute(sharedDirectory))) {
      throw new TypeError('KoboldCpp companion model shared directory cannot be resolved.');
    }
    const selection = resolveKoboldCppModelFile(selectedPath, {
      kind, modelDirectory: typeof sharedDirectory === 'string' && pathApi.isAbsolute(sharedDirectory) ? sharedDirectory : undefined,
      pathApi,
    });
    if (typeof resolveModelDirectory === 'function' && !arePathsEqual(selection.modelDirectory, sharedDirectory)) {
      throw new TypeError('Selected model must stay inside the model storage directory.');
    }
    if (kind === 'main') {
      const oldDirectory = sharedDirectory;
      const comparableOld = typeof oldDirectory === 'string' && pathApi.isAbsolute(oldDirectory)
        ? pathApi.resolve(oldDirectory) : null;
      const sameDirectory = comparableOld && arePathsEqual(comparableOld, selection.modelDirectory);
      if (comparableOld && !sameDirectory) {
        for (const field of ['transcription_model_file', 'embedding_model_file']) {
          const companion = current.paths?.[field];
          if (typeof companion !== 'string' || !companion) continue;
          const companionPath = pathApi.resolve(selection.modelDirectory, companion);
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
        if (typeof resolveModelDirectory !== 'function') candidate.paths.model_directory = selection.modelDirectory;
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
    if (typeof selectedPath !== 'string' || !pathApi.isAbsolute(selectedPath)) {
      throw new TypeError('Installed model selection requires an absolute path.');
    }
    const available = await listInstalledModelFiles(kind);
    const requested = pathApi.resolve(selectedPath);
    const existsInInventory = available.some((entry) => arePathsEqual(entry.path, requested));
    if (!existsInInventory) throw new RangeError('Selected model is no longer present in the configured model inventory.');
    return applyModelFileSelection(kind, selectedPath);
  }

  async function listInstalledModelFiles(kind = 'main') {
    if (typeof listModelFiles !== 'function') throw new TypeError('KoboldCpp model inventory port is unavailable.');
    const extensions = kind === 'main' || kind === 'embedding' ? ['.gguf']
      : kind === 'transcription' ? ['.bin', '.gguf'] : null;
    if (!extensions) throw new TypeError('KoboldCpp model inventory kind is invalid.');
    const contract = getModelDirectoryKind(kind);
    if (Object.hasOwn(current.paths ?? {}, contract.directories)) {
      const directories = validateModelDirectories(current.paths[contract.directories], pathApi);
      const results = [];
      for (const directory of directories) {
        const entries = await listModelFiles(directory, extensions, kind);
        if (!Array.isArray(entries) || results.length + entries.length > 4096) throw new RangeError('Model inventory exceeds 4096 files.');
        for (const entry of entries) {
          if (!entry || !isModelInsideDirectory(entry.path, directory, pathApi)
              || !extensions.includes(pathApi.extname(entry.path).toLowerCase())) throw new TypeError('Invalid model inventory entry.');
          const absolutePath = pathApi.resolve(entry.path);
          const name = pathApi.relative(directory, absolutePath).split(pathApi.sep).join('/');
          if (name !== entry.name) throw new TypeError('Invalid model inventory name.');
          if (!results.some((other) => arePathsEqual(other.path, absolutePath))) results.push({ name, path: absolutePath, directory, ...(entry.analysis ? { analysis: entry.analysis } : {}) });
        }
      }
      return results;
    }
    const directory = typeof resolveModelDirectory === 'function'
      ? resolveModelDirectory(structuredClone(current)) : current.paths?.model_directory;
    if (typeof directory !== 'string' || !pathApi.isAbsolute(directory)) throw new TypeError('Model storage directory must be an absolute path.');
    const entries = await listModelFiles(directory, extensions, kind);
    if (!Array.isArray(entries) || entries.length > 4096) throw new TypeError('KoboldCpp model inventory is invalid or exceeds 4096 files.');
    const root = pathApi.resolve(directory);
    return entries.map((entry) => {
      if (!entry || typeof entry.name !== 'string' || typeof entry.path !== 'string'
          || pathApi.isAbsolute(entry.name)
          || entry.name.split('/').some((part) => !part || part === '.' || part === '..' || pathApi.basename(part) !== part)) {
        throw new TypeError('KoboldCpp model inventory entry is invalid.');
      }
      const absolutePath = pathApi.resolve(entry.path);
      const relativePath = pathApi.relative(root, absolutePath);
      if (!relativePath || relativePath === '..' || relativePath.startsWith(`..${pathApi.sep}`) || pathApi.isAbsolute(relativePath)
          || relativePath.split(pathApi.sep).join('/') !== entry.name || !extensions.includes(pathApi.extname(entry.name).toLowerCase())) {
        throw new TypeError('KoboldCpp model inventory entry escapes its configured directory.');
      }
      return { name: entry.name, path: absolutePath, ...(entry.analysis ? { analysis: entry.analysis } : {}) };
    });
  }

  async function addModelDirectory(kind) {
    if (typeof chooseModelDirectory !== 'function' || typeof inspectModelDirectory !== 'function') throw new TypeError('Model directory ports are unavailable.');
    const selected = await chooseModelDirectory(kind);
    if (selected == null) return { status: 'cancelled' };
    return registerModelDirectory(kind, selected);
  }

  async function registerModelDirectory(kind, selected, { allowExisting = false } = {}) {
    const { directories, file } = getModelDirectoryKind(kind);
    if (typeof inspectModelDirectory !== 'function') throw new TypeError('Model directory ports are unavailable.');
    const [directory] = validateModelDirectories([selected], pathApi);
    const info = await inspectModelDirectory(directory);
    if (!info?.directory || info.symbolicLink || info.reparsePoint) throw new TypeError('Selected model directory must be a regular directory.');
    await commit((candidate) => {
      const existing = validateModelDirectories(candidate.paths[directories], pathApi);
      if (existing.some((entry) => arePathsEqual(entry, directory))) {
        if (allowExisting) return candidate;
        throw new TypeError('Duplicate model directory.');
      }
      if (candidate.paths[file] && !pathApi.isAbsolute(candidate.paths[file])) {
        candidate.paths[file] = existing.length === 1
          ? resolveConfiguredModelPath(candidate.paths[file], existing, pathApi) : '';
      }
      candidate.paths[directories] = validateModelDirectories([...existing, directory], pathApi);
      return candidate;
    });
    return { status: 'added' };
  }

  async function removeModelDirectory(kind, requested) {
    const { directories, file } = getModelDirectoryKind(kind);
    await commit((candidate) => {
      const existing = validateModelDirectories(candidate.paths[directories], pathApi);
      const remaining = existing.filter((entry) => typeof requested !== 'string' || !pathApi.isAbsolute(requested) || !arePathsEqual(entry, requested));
      if (remaining.length === existing.length) throw new RangeError('Model directory is not configured.');
      candidate.paths[directories] = remaining;
      if (candidate.paths[file]) {
        let selected;
        try { selected = resolveConfiguredModelPath(candidate.paths[file], existing, pathApi); } catch { selected = null; }
        if (!selected || !remaining.some((root) => isModelInsideDirectory(selected, root, pathApi))) candidate.paths[file] = '';
      }
      return candidate;
    });
    return { status: 'removed' };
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

  function selectConnectionProfile(profileId) {
    if (typeof profileId !== 'string') throw new TypeError('Model profile ID is required.');
    return commit(candidate => {
      if (!normalizeProfiles(candidate).some(profile => profile.id === profileId)) {
        throw new RangeError('Model profile does not exist.');
      }
      candidate.active_connection_profile_id = profileId;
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

  function resetProfiles() {
    if (!Array.isArray(defaultConnectionProfiles) || !defaultConnectionProfiles.length) {
      throw new TypeError('Default connection profiles are unavailable.');
    }
    return commit(candidate => {
      candidate.connection_profiles = defaultConnectionProfiles.map(normalizeProfile);
      candidate.active_connection_profile_id = candidate.connection_profiles[0].id;
      return candidate;
    });
  }

  resolveState(current);
  return Object.freeze({ getActiveProfile, getSettings, getCompletionConfig, isModelAvailable, updateSettings, selectConnectionProfile, createProfile, updateProfile, deleteProfile, testConnection,
    resetProfiles, selectModelFile, selectInstalledModelFile, listInstalledModelFiles, addModelDirectory, registerModelDirectory, removeModelDirectory });
}
