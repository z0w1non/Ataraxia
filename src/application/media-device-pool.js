import { allocateMediaDevice } from '../domain/media-device-allocation.js';

// 観測・予約を直列化し、実行終了時に必ず予約を返す。
export function createMediaDevicePool({ observe, run } = {}) {
  if (![observe, run].every(fn => typeof fn === 'function')) throw new TypeError('Device pool ports are required.');
  const reservations = new Map();
  let chain = Promise.resolve();
  const serial = action => { const result = chain.then(action); chain = result.catch(() => {}); return result; };
  return async function execute(request, input, { signal } = {}) {
    const token = Symbol();
    const reservation = await serial(async () => {
      signal?.throwIfAborted();
      const decision = allocateMediaDevice(request, await observe({ signal }), [...reservations.values()]);
      signal?.throwIfAborted();
      if (decision.status !== 'allocated') throw Object.assign(new Error('Media device is unavailable.'), { code: 'MEDIA_DEVICE_BUSY', reason: decision.reason });
      reservations.set(token, decision.reservation);
      return decision.reservation;
    });
    try { signal?.throwIfAborted(); return await run(reservation, input, { signal }); }
    finally { await serial(() => reservations.delete(token)); }
  };
}
