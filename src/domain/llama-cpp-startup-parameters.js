const managedFlags = new Set(['model', 'm', 'host', 'port', 'alias', 'a', 'p', 'ctx-size', 'c',
  'n-gpu-layers', 'gpu-layers', 'ngl', 'model-url', 'hf-repo', 'hf-file', 'hf-token',
  'models-dir', 'models-preset', 'rpc']);

export function isValidLlamaCppStartupParameters(value) {
  if (!Array.isArray(value) || value.length > 128) return false;
  const names = new Set();
  return value.every(parameter => {
    if (!parameter || typeof parameter !== 'object' || Array.isArray(parameter)
        || typeof parameter.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]*$/u.test(parameter.name)) return false;
    const name = parameter.name.toLowerCase().replaceAll('_', '-');
    if (managedFlags.has(name) || names.has(name)) return false;
    names.add(name);
    if (Object.keys(parameter).some(key => !['name', 'value'].includes(key))) return false;
    if (!Object.hasOwn(parameter, 'value')) return true;
    const item = parameter.value;
    return ['string', 'number', 'boolean'].includes(typeof item)
      && (typeof item !== 'number' || Number.isFinite(item))
      && (typeof item !== 'string' || item.length <= 4096 && !item.includes('\0'));
  });
}
