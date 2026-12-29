import { allocateMediaDevice } from '../domain/media-device-allocation.js';

// 観測・予約を直列化し、実行終了時に必ず予約を返す。
export function createMediaDevicePool({ observe, run, waitForLocalRelease = false } = {}) {
  if (![observe, run].every(fn => typeof fn === 'function') || typeof waitForLocalRelease !== 'boolean') {
    throw new TypeError('Device pool ports are required.');
  }
  const reservations = new Map();
  const waiters = new Set();
  let chain = Promise.resolve();
  const serial = action => { const result = chain.then(action); chain = result.catch(() => {}); return result; };
  function waitForRelease(signal) {
    return new Promise((resolve, reject) => {
      const wake = () => { waiters.delete(wake); signal?.removeEventListener('abort', abort); resolve(); };
      const abort = () => { waiters.delete(wake); reject(signal.reason); };
      waiters.add(wake); signal?.addEventListener('abort', abort, { once: true });
    });
  }
  return async function execute(request, input, { signal } = {}) {
    const token = Symbol();
    let reservation;
    while (!reservation) {
      const result = await serial(async () => {
        signal?.throwIfAborted();
        const snapshot = await observe({ signal });
        const decision = allocateMediaDevice(request, snapshot, [...reservations.values()]);
        signal?.throwIfAborted();
        if (decision.status !== 'allocated') {
          // 自分の予約だけが原因なら解放を待ち、外部容量不足は直ちに通知する。
          if (waitForLocalRelease && reservations.size && allocateMediaDevice(request, snapshot).status === 'allocated') {
            return { wait: waitForRelease(signal) };
          }
          throw Object.assign(new Error('Media device is unavailable.'), { code: 'MEDIA_DEVICE_BUSY', reason: decision.reason });
        }
        reservations.set(token, decision.reservation);
        return { reservation: decision.reservation };
      });
      if (result.reservation) reservation = result.reservation;
      else await result.wait;
    }
    try { signal?.throwIfAborted(); return await run(reservation, input, { signal }); }
    finally { await serial(() => {
      if (reservations.delete(token)) for (const wake of [...waiters]) wake();
    }); }
  };
}
