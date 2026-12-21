import { modelDirectoryKinds, resolveConfiguredModelPath } from './koboldcpp-model-directories.js';

export const isManagedKoboldCppFlag = name => ['model', 'host', 'port', 'contextsize', 'transcribemodel', 'whispermodel', 'embeddingsmodel',
  'routermode', 'autoswapmode', 'rpcmode'].includes(name.toLowerCase());

function resolveModelFile(modelDirectory, configuredName, extensions, label, pathApi) {
  if (typeof configuredName !== 'string' || !configuredName.trim()) throw new TypeError(`${label} model file is required.`);
  if (pathApi.isAbsolute(configuredName)) {
    throw new TypeError(`${label} model file must stay inside the configured model directory.`);
  }
  const root = pathApi.resolve(modelDirectory);
  const target = pathApi.resolve(root, configuredName);
  const relative = pathApi.relative(root, target);
  if (!relative || relative === '..' || relative.startsWith(`..${pathApi.sep}`) || pathApi.isAbsolute(relative)) {
    throw new TypeError(`${label} model file must stay inside the configured model directory.`);
  }
  if (!extensions.includes(pathApi.extname(target).toLowerCase())) throw new TypeError(`${label} model file extension is unsupported.`);
  return target;
}

export function createKoboldCppLaunchPlan({ settings, executablePath, modelDirectory, pathApi } = {}) {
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
    if (Object.hasOwn(settings.paths ?? {}, directoryField)) {
      const file = resolveConfiguredModelPath(settings.paths[field], settings.paths[directoryField], pathApi);
      if (!extensions.includes(pathApi.extname(file).toLowerCase())) throw new TypeError('Model file extension is unsupported.');
      return file;
    }
    if (typeof modelDirectory !== 'string' || !pathApi.isAbsolute(modelDirectory)) throw new TypeError('KoboldCpp model directory must be absolute.');
    return resolveModelFile(modelDirectory, settings.paths?.[field], extensions, field, pathApi);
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
  for (const parameter of settings.startup_parameters) {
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
  return Object.freeze({ executablePath, args: Object.freeze(args), cwd: pathApi.dirname(executablePath), host: '127.0.0.1', port: settings.server.port });
}
