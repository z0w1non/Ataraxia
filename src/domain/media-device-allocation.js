// 観測済みの GPU と CPU の容量から、既存予約を差し引いて割り当てる。
export function allocateMediaDevice(request, snapshot, reservations = []) {
  const bytes = n => Number.isSafeInteger(n) && n >= 0;
  const gpuId = id => typeof id === 'string' && /^GPU-[A-Za-z0-9-]+$/u.test(id);
  if (!request || !['cpu', 'gpu'].includes(request.device) || !bytes(request.ram) || !bytes(request.vram)
      || (request.device === 'cpu' && request.vram !== 0) || (request.gpuId != null && !gpuId(request.gpuId))
      || (request.device === 'cpu' && request.gpuId != null) || !snapshot || !Array.isArray(snapshot.gpus)
      || !Array.isArray(reservations) || !Number.isSafeInteger(snapshot.cpuSlots) || snapshot.cpuSlots < 1
      || (snapshot.freeRam !== null && !bytes(snapshot.freeRam))) throw new TypeError('Invalid device allocation.');
  const devices = new Map();
  for (const gpu of snapshot.gpus) {
    if (!gpuId(gpu.id) || devices.has(gpu.id) || (gpu.freeVram !== null && !bytes(gpu.freeVram))) throw new TypeError('Invalid GPU inventory.');
    devices.set(gpu.id, gpu.freeVram);
  }
  let ram = 0, cpu = 0;
  const used = new Map();
  for (const item of reservations) {
    if (!item || !['cpu', 'gpu'].includes(item.device) || !bytes(item.ram) || !bytes(item.vram)
        || (item.device === 'cpu' && (item.vram || item.gpuId != null)) || (item.device === 'gpu' && !gpuId(item.gpuId))) {
      throw new TypeError('Invalid device reservation.');
    }
    ram += item.ram;
    if (item.device === 'cpu') cpu++;
    else used.set(item.gpuId, (used.get(item.gpuId) ?? 0) + item.vram);
  }
  if (!Number.isSafeInteger(ram) || [...used.values()].some(n => !Number.isSafeInteger(n))) throw new RangeError('Reservation exceeds limit.');
  if (snapshot.freeRam === null || snapshot.freeRam - ram < request.ram) return { status: 'waiting', reason: 'ram' };
  if (request.device === 'cpu') return cpu < snapshot.cpuSlots
    ? { status: 'allocated', reservation: { device: 'cpu', ram: request.ram, vram: 0 } } : { status: 'waiting', reason: 'cpu' };
  const candidates = [...devices].filter(([id, free]) => (!request.gpuId || id === request.gpuId)
    && free !== null && free - (used.get(id) ?? 0) >= request.vram)
    .sort(([a, x], [b, y]) => (y - (used.get(b) ?? 0)) - (x - (used.get(a) ?? 0)) || a.localeCompare(b));
  if (!candidates.length) return { status: 'waiting', reason: 'gpu' };
  return { status: 'allocated', reservation: { device: 'gpu', gpuId: candidates[0][0], ram: request.ram, vram: request.vram } };
}
