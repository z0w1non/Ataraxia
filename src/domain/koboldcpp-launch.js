import { modelDirectoryKinds, resolveConfiguredModelPath } from './koboldcpp-model-directories.js';
import { resolveLlmAuxiliaryParameter, listLlmAuxiliaryFiles } from './llm-auxiliary-model-paths.js';

export const isManagedKoboldCppFlag = name => ['model', 'host', 'port', 'contextsize', 'transcribemodel', 'whispermodel', 'embeddingsmodel',
  'routermode', 'autoswapmode', 'rpcmode'].includes(name.toLowerCase());

export function createKoboldCppLaunchPlan({ settings, executablePath, pathApi, modelStorageRoot } = {}) {
  if (!pathApi || typeof pathApi.isAbsolute !== 'function' || typeof pathApi.resolve !== 'function'
      || typeof pathApi.relative !== 'function' || typeof pathApi.extname !== 'function'
      || typeof pathApi.dirname !== 'function' || typeof pathApi.sep !== 'string' || !pathApi.sep) {
    throw new TypeError('KoboldCpp launch planning requires a path adapter.');
  }
  if (!settings?.server || !Number.isSafeInteger(settings.server.port) || settings.server.port < 1 || settings.server.port > 65535) throw new TypeError('KoboldCpp loopback server port is invalid.');
  if (settings.server.host !== undefined && settings.server.host !== '127.0.0.1') throw new TypeError('KoboldCpp server must bind to IPv4 loopback.');
  if (typeof executablePath !== 'string' || !pathApi.isAbsolute(executablePath)) throw new TypeError('KoboldCpp executable path must be absolute.');
  const resolveFile = (kind, field, extensions) => {
    const directoryField = modelDirectoryKinds[kind].directories;
    const file = resolveConfiguredModelPath(settings.paths?.[field], settings.paths?.[directoryField], pathApi);
    if (!extensions.includes(pathApi.extname(file).toLowerCase())) throw new TypeError('Model file extension is unsupported.');
    return file;
  };
  const modelPath = resolveFile('main', 'model_file', ['.gguf']);
  const context = settings.request_parameters?.context_size;
  if (!Number.isSafeInteger(context) || context < 1) throw new TypeError('KoboldCpp context size must be a positive integer.');
  const args = ['--model', modelPath, '--port', String(settings.server.port), '--contextsize', String(context)];
  for (const [kind, field, flag, extensions] of [
    ['transcription', 'transcription_model_file', '--transcribemodel', ['.bin', '.gguf']],
    ['embedding', 'embedding_model_file', '--embeddingsmodel', ['.gguf']],
  ]) {
    const name = settings.paths?.[field];
    if (name) args.push(flag, resolveFile(kind, field, extensions));
  }
  if (!Array.isArray(settings.startup_parameters)) throw new TypeError('KoboldCpp startup parameters must be an array.');
  let jinjaConfigured = false;
  const auxiliary = [];
  for (const raw of settings.startup_parameters) {
    const parameter = resolveLlmAuxiliaryParameter(raw, { root: modelStorageRoot, pathApi, backend: 'koboldcpp' });
    auxiliary.push(parameter);
    if (!parameter || typeof parameter.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/u.test(parameter.name)
        || isManagedKoboldCppFlag(parameter.name)) throw new TypeError('KoboldCpp startup parameter is invalid or managed by shared settings.');
    if (['jinja', 'jinja_kwargs', 'jinja-kwargs', 'jinjathink'].includes(parameter.name)) jinjaConfigured = true;
    args.push(`--${parameter.name}`);
    if (Object.hasOwn(parameter, 'value')) {
      const value = parameter.value;
      if (!['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) throw new TypeError('KoboldCpp startup parameter value is invalid.');
      args.push(typeof value === 'boolean' ? String(value) : String(value));
    }
  }
  args.push('--host', '127.0.0.1');
  if (!jinjaConfigured) args.push('--jinja');
  const auxiliaryFiles = listLlmAuxiliaryFiles(auxiliary, 'koboldcpp');
  return Object.freeze({ executablePath, args: Object.freeze(args), cwd: pathApi.dirname(executablePath), host: '127.0.0.1', port: settings.server.port,
    ...(auxiliaryFiles.length ? { auxiliaryFiles } : {}) });
}
