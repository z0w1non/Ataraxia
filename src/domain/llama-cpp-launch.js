import { resolveConfiguredModelPath } from './koboldcpp-model-directories.js';
import { isValidLlamaCppStartupParameters } from './llama-cpp-startup-parameters.js';

export function createLlamaCppLaunchPlan({ settings, executablePath, modelDirectory, pathApi } = {}) {
  if (!pathApi || typeof pathApi.isAbsolute !== 'function' || !pathApi.isAbsolute(executablePath)) {
    throw new TypeError('llama.cpp executable must be an absolute path.');
  }
  const profile = settings?.connection_profiles?.find(item => item.id === settings.active_connection_profile_id);
  if (!profile || profile.token_count_request_format !== 'llama-cpp' || profile.protocol !== 'openai-chat-completions'
      || profile.host !== '127.0.0.1' || !Number.isSafeInteger(profile.port) || profile.port < 1 || profile.port > 65535
      || !/^[A-Za-z0-9_-]{1,256}$/u.test(profile.model_id ?? '')) throw new TypeError('Invalid managed llama.cpp profile.');
  const context = settings.request_parameters?.context_size;
  if (!Number.isSafeInteger(context) || context < 1) throw new TypeError('Invalid llama.cpp context size.');
  const file = settings.paths?.model_file;
  const roots = settings.paths?.model_directories ?? [];
  const model = roots.length ? resolveConfiguredModelPath(file, roots, pathApi)
    : resolveConfiguredModelPath(file, [modelDirectory], pathApi);
  if (pathApi.extname(model).toLowerCase() !== '.gguf') throw new TypeError('llama.cpp requires a GGUF model.');
  const build = settings.llama_cpp?.build ?? 'cpu';
  if (!['cpu', 'vulkan'].includes(build)) throw new TypeError('Unsupported llama.cpp build.');
  const args = ['--model', model, '--host', '127.0.0.1', '--port', String(profile.port), '--alias', profile.model_id,
    '--ctx-size', String(context), '--n-gpu-layers', build === 'vulkan' ? '99' : '0'];
  const parameters = settings.llama_cpp?.startup_parameters ?? [];
  if (!isValidLlamaCppStartupParameters(parameters)) throw new TypeError('Invalid llama.cpp startup parameters.');
  for (const parameter of parameters) {
    args.push('--' + parameter.name);
    if (Object.hasOwn(parameter, 'value')) args.push(String(parameter.value));
  }
  return Object.freeze({ executablePath, args: Object.freeze(args), cwd: pathApi.dirname(executablePath), host: '127.0.0.1', port: profile.port });
}
