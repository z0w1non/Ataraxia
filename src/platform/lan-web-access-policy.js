import { isIP } from 'node:net';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function normalizeLanAddress(value) {
  if (typeof value !== 'string' || value.includes('%')) return null;
  const version = isIP(value);
  if (version === 4) return value;
  if (version !== 6) return null;
  let canonical;
  try { canonical = new URL('http://[' + value + ']/').hostname.slice(1, -1).toLowerCase(); }
  catch { return null; }
  const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/u.exec(canonical);
  if (mapped) {
    const high = parseInt(mapped[1], 16), low = parseInt(mapped[2], 16);
    return [high >> 8, high & 255, low >> 8, low & 255].join('.');
  }
  return canonical;
}

const hash = token => createHash('sha256').update(token).digest();
export function createLanAccessPolicy({ now = Date.now, initial = {} } = {}) {
  let addresses = new Map(), devices = new Map();
  const failures = new Map();
  function setAddresses(items) {
    if (!Array.isArray(items) || items.length > 256) throw new TypeError('Invalid IP list.');
    const next = new Map();
    for (const item of items) {
      const address = normalizeLanAddress(item?.address);
      if (!address || typeof item.enabled !== 'boolean' || next.has(address)) throw new TypeError('Invalid or duplicate IP.');
      next.set(address, { address, enabled: item.enabled });
    }
    addresses = next;
  }
  setAddresses(initial.addresses ?? []);
  for (const device of initial.devices ?? []) {
    if (typeof device.id !== 'string' || typeof device.name !== 'string' || !normalizeLanAddress(device.address)
        || !/^[a-f0-9]{64}$/u.test(device.tokenHash) || !Number.isSafeInteger(device.expiresAt)
        || typeof device.requests !== 'boolean') throw new TypeError('Invalid device.');
    devices.set(device.id, { ...device, address: normalizeLanAddress(device.address) });
  }
  const allowed = address => addresses.get(normalizeLanAddress(address))?.enabled === true;
  return Object.freeze({
    setAddresses,
    issue({ id, name, address, requests = false, expiresAt }) {
      address = normalizeLanAddress(address);
      if (typeof id !== 'string' || !id || devices.has(id) || typeof name !== 'string' || !name.trim() || name.length > 100
          || !allowed(address) || typeof requests !== 'boolean' || !Number.isSafeInteger(expiresAt) || expiresAt <= now()) {
        throw new TypeError('Invalid device approval.');
      }
      const token = randomBytes(32).toString('base64url');
      devices.set(id, { id, name: name.trim(), address, requests, expiresAt, tokenHash: hash(token).toString('hex') });
      return token;
    },
    revoke: id => devices.delete(id),
    setDeviceRequests(id, requests) {
      const device = devices.get(id);
      if (!device || typeof requests !== 'boolean') throw new TypeError('Invalid device permission.');
      device.requests = requests;
    },
    authenticate(peer, token, { recordFailure = true } = {}) {
      const address = normalizeLanAddress(peer), time = now();
      const prior = failures.get(address);
      if (!address || !allowed(address) || (recordFailure && prior && time - prior.time < 60_000 && prior.count >= 10)) return null;
      const candidate = typeof token === 'string' && token.length <= 128 ? hash(token) : null;
      const device = candidate && [...devices.values()].find(item => item.address === address && item.expiresAt > time
        && timingSafeEqual(Buffer.from(item.tokenHash, 'hex'), candidate));
      if (device) { if (recordFailure) failures.delete(address); return { id: device.id, requests: device.requests }; }
      if (!recordFailure) return null;
      if (failures.size >= 1024 && !prior) failures.delete(failures.keys().next().value);
      failures.set(address, { time: prior && time - prior.time < 60_000 ? prior.time : time,
        count: prior && time - prior.time < 60_000 ? prior.count + 1 : 1 });
      return null;
    },
    snapshot: () => structuredClone({ addresses: [...addresses.values()], devices: [...devices.values()] }),
  });
}
