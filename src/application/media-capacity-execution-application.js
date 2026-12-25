// Only trusted composition supplies operations and their capacity requirements.
export function createMediaCapacityExecutionApplication({ checkCapacity, operations } = {}) {
  if (typeof checkCapacity !== 'function' || !operations || typeof operations !== 'object') {
    throw new TypeError('Capacity checking and operations are required.');
  }
  const ports = new Map();
  for (const phase of ['acquisition', 'extraction', 'generation']) {
    const port = operations[phase];
    if (port === undefined) continue;
    if (typeof port?.prepare !== 'function' || typeof port?.execute !== 'function') {
      throw new TypeError('Each media operation requires preparation and execution.');
    }
    ports.set(phase, { prepare: port.prepare, execute: port.execute });
  }
  return async function execute(request, { signal } = {}) {
    // Keep the checked paths and requirements identical to those passed to the operation.
    const input = structuredClone(request);
    const phase = input?.phase;
    const operation = ports.get(phase);
    if (!operation) throw new TypeError('A supported media operation is required.');
    signal?.throwIfAborted();
    // The trusted operation derives paths and requirements from its own artifacts.
    const prepared = structuredClone(await operation.prepare(input, { signal }));
    signal?.throwIfAborted();
    const assessment = await checkCapacity({ phase, paths: prepared.paths,
      requirements: prepared.requirements, alternatives: prepared.alternatives }, { signal });
    signal?.throwIfAborted();
    if (assessment.status !== 'available') {
      const error = new Error('Media capacity is unavailable.');
      error.code = 'MEDIA_CAPACITY_UNAVAILABLE';
      error.assessment = assessment;
      throw error;
    }
    const gpuId = prepared.requirements.vram_bytes > 0 ? assessment.gpu_ids?.[0] : null;
    if (prepared.requirements.vram_bytes > 0 && (typeof gpuId !== 'string' || !gpuId
        || (prepared.requirements.gpu_id !== undefined && gpuId !== prepared.requirements.gpu_id))) {
      throw new TypeError('Capacity assessment did not approve the requested GPU.');
    }
    // Trusted executors must use this device for GPU work.
    return operation.execute(prepared.input, { signal, gpuId });
  };
}
