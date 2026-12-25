// Only trusted composition supplies operations and their capacity requirements.
export function createMediaCapacityExecutionApplication({ checkCapacity, operations } = {}) {
  if (typeof checkCapacity !== 'function' || !operations || typeof operations !== 'object') {
    throw new TypeError('Capacity checking and operations are required.');
  }
  const ports = new Map(['acquisition', 'extraction', 'generation']
    .filter((phase) => typeof operations[phase] === 'function')
    .map((phase) => [phase, operations[phase]]));
  return async function execute(request, { signal } = {}) {
    // Keep the checked paths and requirements identical to those passed to the operation.
    const input = structuredClone(request);
    const operation = ports.get(input?.phase);
    if (!operation) throw new TypeError('A supported media operation is required.');
    signal?.throwIfAborted();
    const assessment = await checkCapacity(input, { signal });
    signal?.throwIfAborted();
    if (assessment.status !== 'available') {
      const error = new Error('Media capacity is unavailable.');
      error.code = 'MEDIA_CAPACITY_UNAVAILABLE';
      error.assessment = assessment;
      throw error;
    }
    return operation(input, { signal });
  };
}
