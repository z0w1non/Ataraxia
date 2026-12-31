// 観測できた資源だけを使用する。明示された設定は呼出元で優先する。
export function selectLlamaExecutionBuild(requested, observation = {}) {
  if (!['auto', 'cpu', 'vulkan'].includes(requested)) throw new TypeError('Unsupported llama.cpp build.');
  if (requested !== 'auto') return { build: requested, reason: 'explicit' };
  if (observation.vulkanLoader === true && observation.hardwareGpu === true) {
    return { build: 'vulkan', reason: 'hardware_and_loader' };
  }
  return { build: 'cpu', reason: 'gpu_unconfirmed' };
}

export function planLocalExecutionResources({ availableThreads, freeRam } = {}) {
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const result = {};
  if (positive(availableThreads)) result.threads = Math.max(1, availableThreads - 1);
  if (positive(freeRam)) {
    const batch = freeRam < 4 * 1024 ** 3 ? 64 : freeRam < 8 * 1024 ** 3 ? 128 : 256;
    result.batch = batch;
    result.microbatch = Math.min(128, batch);
  }
  return result;
}

export function fitExecutionBatches(tuning, parameters, batchName, microbatchName) {
  const find = name => parameters.find(parameter => parameter.name.toLowerCase().replaceAll('_', '-') === name)?.value;
  const batch = find(batchName), microbatch = find(microbatchName);
  const positive = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;
  return { ...tuning,
    ...(positive(batch) && tuning.microbatch !== undefined ? { microbatch: Math.min(tuning.microbatch, Number(batch)) } : {}),
    ...(positive(microbatch) && tuning.batch !== undefined ? { batch: Math.max(tuning.batch, Number(microbatch)) } : {}) };
}

export function applyKoboldExecutionResources(settings, observation) {
  const parameters = [...(settings.startup_parameters ?? [])];
  const tuning = fitExecutionBatches(planLocalExecutionResources(observation), parameters, 'batchsize', 'ubatchsize');
  const configured = new Set(parameters.map(parameter => parameter.name.toLowerCase()));
  for (const [name, value] of [['batchsize', tuning.batch], ['ubatchsize', tuning.microbatch]]) {
    if (value !== undefined && !configured.has(name)) parameters.push({ name, value });
  }
  // threads=0 と gpulayers=-1 はバックエンドの自動設定を保持する。
  if (!configured.has('threads') && tuning.threads !== undefined) parameters.push({ name: 'threads', value: tuning.threads });
  return { ...settings, startup_parameters: parameters };
}
// GPUに配置する末尾層と層外重みの上限に、実行時の余裕を加える。
export function estimateGpuOffloadBytes(shape, layers, reserveBytes) {
  if (!Array.isArray(shape?.layerBytes) || !shape.layerBytes.length
      || shape.layerBytes.some(n => !Number.isSafeInteger(n) || n < 1)
      || !Number.isSafeInteger(shape.otherBytes) || shape.otherBytes < 0
      || !Number.isSafeInteger(layers) || layers < -1 || !Number.isSafeInteger(reserveBytes) || reserveBytes < 0) return null;
  const count = layers < 0 ? shape.layerBytes.length : Math.min(layers, shape.layerBytes.length);
  const bytes = shape.otherBytes + shape.layerBytes.slice(shape.layerBytes.length - count).reduce((a, b) => a + b, 0) + reserveBytes;
  return Number.isSafeInteger(bytes) ? bytes : null;
}

