// 容量を再確認して GPU を排他的に予約する。実行中の別ジョブへ同じ GPU を割り当てない。
export function createMediaGpuLeases({ checkCapacity } = {}) {
  if (typeof checkCapacity !== 'function') throw new TypeError('A capacity port is required.');
  const occupied = new Map();
  const waiters = new Set();
  let chain = Promise.resolve();
  const serial = action => {
    const result = chain.then(action);
    chain = result.catch(() => {});
    return result;
  };
  function waitForRelease({ signal } = {}) {
    signal?.throwIfAborted();
    if (!occupied.size) return Promise.resolve(false);
    return new Promise((resolve, reject) => {
      const finish = () => { signal?.removeEventListener('abort', abort); waiters.delete(finish); resolve(true); };
      const abort = () => { waiters.delete(finish); reject(signal.reason); };
      waiters.add(finish); signal?.addEventListener('abort', abort, { once: true });
    });
  }
  return Object.freeze({ waitForRelease,
    async acquire({ paths, requirements }, { signal } = {}) {
      for (;;) {
        const result = await serial(async () => {
        signal?.throwIfAborted();
        const assessment = await checkCapacity({ phase: 'generation', paths, requirements }, { signal });
        signal?.throwIfAborted();
        if (assessment.status !== 'available') {
          const resourceShortage = assessment.checks?.some(item => ['ram', 'vram'].includes(item.kind) && item.status === 'insufficient')
            && assessment.checks.every(item => ['ram', 'vram'].includes(item.kind) || item.status === 'available');
          if (resourceShortage && occupied.size) return { wait: waitForRelease({ signal }) };
          throw Object.assign(new Error('Media capacity unavailable.'), { code: 'MEDIA_CAPACITY_UNAVAILABLE', assessment });
        }
        const freeRam = assessment.checks?.find(item => item.kind === 'ram')?.free_bytes;
        const reservedRam = [...occupied.values()].reduce((sum, bytes) => sum + bytes, 0);
        if (Number.isSafeInteger(freeRam) && freeRam - reservedRam < requirements.ram_bytes && occupied.size) {
          return { wait: waitForRelease({ signal }) };
        }
        const gpuId = assessment.gpu_ids?.find(id => /^GPU-[A-Za-z0-9-]+$/u.test(id) && !occupied.has(id));
        if (!gpuId && occupied.size) return { wait: waitForRelease({ signal }) };
        if (!gpuId) throw Object.assign(new Error('No verified GPU is available.'), { code: 'MEDIA_DEVICE_BUSY' });
        occupied.set(gpuId, requirements.ram_bytes);
        let released = false;
        return { lease: Object.freeze({ gpuId, release: () => serial(() => {
          if (!released) { released = true; occupied.delete(gpuId); for (const wake of [...waiters]) wake(); }
        }) }) };
        });
        if (result.lease) return result.lease;
        await result.wait;
      }
    }
  });
}
