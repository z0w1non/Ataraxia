import { resolveConfiguredModelPath } from './koboldcpp-model-directories.js';
import { isValidLlamaCppStartupParameters } from './llama-cpp-startup-parameters.js';
import { fitExecutionBatches, planLocalExecutionResources } from './local-execution-resources.js';
import { resolveLlmAuxiliaryParameter, listLlmAuxiliaryFiles } from './llm-auxiliary-model-paths.js';

function invalidSetting(code, message) {
  return Object.assign(new TypeError(message), { code });
}

export function createLlamaCppLaunchPlan({ settings, executablePath, pathApi, resourceObservation, automaticResources = false, modelStorageRoot } = {}) {
  if (!pathApi || typeof pathApi.isAbsolute !== 'function' || !pathApi.isAbsolute(executablePath)) {
    throw new TypeError('llama.cpp executable must be an absolute path.');
  }
  const profile = settings?.connection_profiles?.find(item => item.id === settings.active_connection_profile_id);
  if (!profile || profile.local_backend !== 'llama-cpp' || profile.protocol !== 'openai-chat-completions'
      || profile.host !== '127.0.0.1' || !Number.isSafeInteger(profile.port) || profile.port < 1 || profile.port > 65535
      || !/^[A-Za-z0-9_-]{1,256}$/u.test(profile.model_id ?? '')) throw invalidSetting('LLAMA_PROFILE_INVALID', 'Invalid managed llama.cpp profile.');
  const context = settings.request_parameters?.context_size;
  if (!Number.isSafeInteger(context) || context < 1) throw invalidSetting('LLAMA_CONTEXT_INVALID', 'Invalid llama.cpp context size.');
  const file = settings.paths?.model_file;
  const roots = settings.paths?.model_directories ?? [];
  if (typeof file !== 'string' || !file.trim()) throw invalidSetting('LLAMA_MODEL_REQUIRED', 'A llama.cpp model is required.');
  let model;
  try {
    model = resolveConfiguredModelPath(file, roots, pathApi);
  } catch { throw invalidSetting('LLAMA_MODEL_PATH_INVALID', 'Invalid llama.cpp model location.'); }
  if (pathApi.extname(model).toLowerCase() !== '.gguf') throw invalidSetting('LLAMA_MODEL_FORMAT_INVALID', 'llama.cpp requires a GGUF model.');
  const build = settings.llama_cpp?.build ?? 'cpu';
  if (!['cpu', 'vulkan'].includes(build)) throw invalidSetting('LLAMA_BUILD_INVALID', 'Unsupported llama.cpp build.');
  const args = ['--model', model, '--host', '127.0.0.1', '--port', String(profile.port), '--alias', profile.model_id,
    '--ctx-size', String(context), '--n-gpu-layers', build === 'vulkan' ? '99' : '0'];
  const parameters = settings.llama_cpp?.startup_parameters ?? [];
  if (!isValidLlamaCppStartupParameters(parameters)) throw invalidSetting('LLAMA_PARAMETERS_INVALID', 'Invalid llama.cpp startup parameters.');
  const tuning = fitExecutionBatches(planLocalExecutionResources(resourceObservation), parameters, 'batch-size', 'ubatch-size');
  if (build === 'vulkan') args[args.length - 1] = automaticResources ? 'auto' : '99';
  const configured = new Set(parameters.map(parameter => parameter.name.toLowerCase().replaceAll('_', '-')));
  for (const [name, value] of [['threads', tuning.threads], ['batch-size', tuning.batch], ['ubatch-size', tuning.microbatch]]) {
    if (value !== undefined && !configured.has(name)) args.push('--' + name, String(value));
  }
  const auxiliary = [];
  for (const raw of parameters) {
    const parameter = resolveLlmAuxiliaryParameter(raw, { root: modelStorageRoot, pathApi, backend: 'llama-cpp' });
    auxiliary.push(parameter);
    args.push('--' + parameter.name);
    if (Object.hasOwn(parameter, 'value')) args.push(String(parameter.value));
  }
  const auxiliaryFiles = listLlmAuxiliaryFiles(auxiliary, 'llama-cpp');
  return Object.freeze({ executablePath, args: Object.freeze(args), cwd: pathApi.dirname(executablePath), host: '127.0.0.1', port: profile.port,
    ...(auxiliaryFiles.length ? { auxiliaryFiles } : {}) });
}
