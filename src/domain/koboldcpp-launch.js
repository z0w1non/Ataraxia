import path from 'node:path';

const managedFlags = new Set(['model', 'port', 'contextsize', 'transcribemodel', 'whispermodel', 'embeddingsmodel']);

function resolveModelFile(modelDirectory, configuredName, extensions, label) {
  if (typeof configuredName !== 'string' || !configuredName.trim()) throw new TypeError(`${label} model file is required.`);
  if (path.isAbsolute(configuredName) || configuredName.split(/[\\/]/u).some((part) => part === '..')) {
    throw new TypeError(`${label} model file must stay inside the configured model directory.`);
  }
  const root = path.resolve(modelDirectory);
  const target = path.resolve(root, configuredName);
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) throw new TypeError(`${label} model file must stay inside the configured model directory.`);
  if (!extensions.includes(path.extname(target).toLowerCase())) throw new TypeError(`${label} model file extension is unsupported.`);
  return target;
}

export function createKoboldCppLaunchPlan({ settings, executablePath, modelDirectory } = {}) {
  if (!settings?.server || !Number.isSafeInteger(settings.server.port) || settings.server.port < 1 || settings.server.port > 65535) throw new TypeError('KoboldCpp loopback server port is invalid.');
  if (typeof executablePath !== 'string' || !path.isAbsolute(executablePath)) throw new TypeError('KoboldCpp executable path must be absolute.');
  if (typeof modelDirectory !== 'string' || !path.isAbsolute(modelDirectory)) throw new TypeError('KoboldCpp model directory must be absolute.');
  const modelPath = resolveModelFile(modelDirectory, settings.paths?.model_file, ['.gguf'], 'Main');
  const context = settings.request_parameters?.context_size;
  if (!Number.isSafeInteger(context) || context < 1) throw new TypeError('KoboldCpp context size must be a positive integer.');
  const args = ['--model', modelPath, '--port', String(settings.server.port), '--contextsize', String(context)];
  for (const [field, flag, extensions] of [
    ['transcription_model_file', '--transcribemodel', ['.bin', '.gguf']],
    ['embedding_model_file', '--embeddingsmodel', ['.gguf']],
  ]) {
    const name = settings.paths?.[field];
    if (name) args.push(flag, resolveModelFile(modelDirectory, name, extensions, field));
  }
  if (!Array.isArray(settings.startup_parameters)) throw new TypeError('KoboldCpp startup parameters must be an array.');
  let jinjaConfigured = false;
  for (const parameter of settings.startup_parameters) {
    if (!parameter || typeof parameter.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/u.test(parameter.name)
        || managedFlags.has(parameter.name.toLowerCase())) throw new TypeError('KoboldCpp startup parameter is invalid or managed by shared settings.');
    if (['jinja', 'jinja_kwargs', 'jinja-kwargs', 'jinjathink'].includes(parameter.name)) jinjaConfigured = true;
    args.push(`--${parameter.name}`);
    if (Object.hasOwn(parameter, 'value')) {
      const value = parameter.value;
      if (!['string', 'number', 'boolean'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value))) throw new TypeError('KoboldCpp startup parameter value is invalid.');
      args.push(typeof value === 'boolean' ? String(value) : String(value));
    }
  }
  if (!jinjaConfigured) args.push('--jinja');
  return Object.freeze({ executablePath, args: Object.freeze(args), cwd: path.dirname(executablePath), host: '127.0.0.1', port: settings.server.port });
}
