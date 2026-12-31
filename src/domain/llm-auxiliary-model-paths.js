// 起動設定の補助モデル名は用途別の標準配置から解決する。絶対パスは明示指定として扱う。
export function resolveLlmAuxiliaryParameter(parameter, { root, pathApi, backend }) {
  const name = parameter.name.toLowerCase().replaceAll('_', '-');
  if (!['mmproj', 'lora', ...(backend === 'llama-cpp' ? ['lora-scaled'] : [])].includes(name)) return parameter;
  if (typeof parameter.value !== 'string' || !parameter.value.trim()) throw new TypeError('An auxiliary model path is required.');
  const resolve = (value, kind) => {
    if (!value || !pathApi || !pathApi.isAbsolute(value) && (typeof root !== 'string' || !pathApi.isAbsolute(root)
        || pathApi.basename(value) !== value || value === '.' || value === '..')) throw new TypeError('Invalid auxiliary model path.');
    const file = pathApi.isAbsolute(value) ? pathApi.resolve(value) : pathApi.join(root, 'llm', kind, value);
    if (pathApi.extname(file).toLowerCase() !== '.gguf') throw new TypeError('An auxiliary GGUF model is required.');
    return file;
  };
  const kind = name === 'mmproj' ? 'projectors' : 'loras';
  const values = backend === 'llama-cpp' && name !== 'mmproj' ? parameter.value.split(',') : [parameter.value];
  const resolved = values.map(value => {
    if (name !== 'lora-scaled') return resolve(value.trim(), kind);
    const match = /^(.*):(-?(?:\d+(?:\.\d+)?|\.\d+))$/u.exec(value.trim());
    if (!match || !Number.isFinite(Number(match[2]))) throw new TypeError('Invalid scaled LoRA.');
    return resolve(match[1], kind) + ':' + match[2];
  });
  return { ...parameter, value: resolved.join(',') };
}

export function listLlmAuxiliaryFiles(parameters, backend) {
  const files = [];
  for (const parameter of parameters) {
    const name = parameter.name.toLowerCase().replaceAll('_', '-');
    if (!['mmproj', 'lora', ...(backend === 'llama-cpp' ? ['lora-scaled'] : [])].includes(name)) continue;
    const values = backend === 'llama-cpp' && name !== 'mmproj' ? parameter.value.split(',') : [parameter.value];
    for (const value of values) files.push(name === 'lora-scaled' ? value.slice(0, value.lastIndexOf(':')) : value);
  }
  return files;
}
