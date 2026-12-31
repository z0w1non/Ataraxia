// @ts-check
/** @typedef {import('./media-capacity-types.js').MediaCapacitySnapshot} MediaCapacitySnapshot */
/** @typedef {import('./media-capacity-types.js').MediaCapacityRequirements} MediaCapacityRequirements */
/** @typedef {import('./media-capacity-types.js').CapacityCheck} CapacityCheck */
/** @typedef {import('./media-capacity-types.js').MediaCapacityAssessment} MediaCapacityAssessment */
/** @param {unknown} value @returns {value is number} */
const bytes = (value) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
/** @param {unknown} value */
const optionalBytes = (value) => value === null || bytes(value);
const gpuVendors = new Set(['nvidia', 'amd', 'intel', 'apple', 'qualcomm', 'unknown']);

// 表示には観測から判定できる分類だけを渡す。
/** @param {MediaCapacityAssessment | null | undefined} assessment */
export function mediaCapacityFailureReason(assessment) {
  const checks = Array.isArray(assessment?.checks) ? assessment.checks : [];
  if (checks.some(check => ['destination', 'temporary', 'shared_storage', 'unidentified_storage'].includes(check.kind)
      && check.status === 'insufficient')) return 'storage';
  if (assessment?.gpu_state === 'contended') return 'gpu_busy';
  if (checks.some(check => check.kind === 'vram' && check.status === 'insufficient')) return 'gpu_limit';
  if (checks.some(check => check.kind === 'ram' && check.status === 'insufficient')) return 'memory';
  if (checks.some(check => check.status === 'unknown')) return 'capacity_unknown';
  return 'capacity';
}

// Unknown observations never authorize an acquisition or generation.
/** @param {MediaCapacitySnapshot} snapshot @param {MediaCapacityRequirements} requirements
 * @returns {MediaCapacityAssessment} */
export function assessMediaCapacity(snapshot, requirements) {
  if (!snapshot || !Array.isArray(snapshot.gpus) || !Array.isArray(snapshot.storage)
      || !['complete', 'unknown'].includes(snapshot.gpu_inventory)
      || !optionalBytes(snapshot.ram?.free_bytes)
      || !bytes(requirements?.ram_bytes) || !bytes(requirements?.vram_bytes)
      || !bytes(requirements?.storage_bytes) || !bytes(requirements?.temporary_bytes)
      || (requirements.gpu_id !== undefined && (typeof requirements.gpu_id !== 'string'
        || !requirements.gpu_id || requirements.gpu_id.length > 256))) {
    throw new TypeError('Invalid media capacity observation or requirements.');
  }
  const ids = new Set();
  for (const gpu of snapshot.gpus) {
    if (!gpu || typeof gpu.id !== 'string' || !gpu.id || ids.has(gpu.id)
        || typeof gpu.name !== 'string' || !optionalBytes(gpu.free_bytes)
        || (gpu.vendor !== undefined && !gpuVendors.has(gpu.vendor))
        || !optionalBytes(gpu.total_bytes)
        || (gpu.free_bytes !== null && gpu.total_bytes !== null && gpu.free_bytes > gpu.total_bytes)) {
      throw new TypeError('Invalid GPU observation.');
    }
    ids.add(gpu.id);
  }
  const storage = new Map();
  for (const entry of snapshot.storage) {
    if (!entry || !['destination', 'temporary'].includes(entry.kind) || storage.has(entry.kind)
        || !optionalBytes(entry.free_bytes) || (entry.volume_id !== null && typeof entry.volume_id !== 'string')) {
      throw new TypeError('Invalid storage observation.');
    }
    storage.set(entry.kind, entry);
  }
  /** @type {CapacityCheck[]} */
  const checks = [];
  /** @param {CapacityCheck['kind']} kind @param {number | null | undefined} available @param {number} required */
  const check = (kind, available, required) => {
    checks.push({ kind, status: required === 0 ? 'available' : available == null ? 'unknown'
      : available >= required ? 'available' : 'insufficient', required_bytes: required, free_bytes: available ?? null });
  };
  check('ram', snapshot.ram.free_bytes, requirements.ram_bytes);
  const candidates = requirements.gpu_id === undefined ? snapshot.gpus
    : snapshot.gpus.filter((gpu) => gpu.id === requirements.gpu_id);
  const eligible = requirements.vram_bytes === 0 ? []
    : candidates.filter((gpu) => gpu.free_bytes !== null && gpu.free_bytes >= requirements.vram_bytes);
  const requiredVram = requirements.vram_bytes;
  // A missing total or free value matters only when it could change the decision.
  const gpuUnknown = (snapshot.gpu_inventory === 'unknown' && (requirements.gpu_id === undefined || !candidates.length)) || candidates.some((gpu) =>
    (gpu.free_bytes === null || gpu.total_bytes === null)
      && (gpu.total_bytes === null || gpu.total_bytes >= requiredVram)
      && (gpu.free_bytes === null || gpu.free_bytes < requiredVram));
  const contended = candidates.some((gpu) => gpu.free_bytes !== null && gpu.free_bytes < requiredVram
    && gpu.total_bytes !== null && gpu.total_bytes >= requiredVram);
  const gpuState = requiredVram === 0 ? 'not_required' : eligible.length ? 'available' : contended ? 'contended'
    : gpuUnknown ? 'unknown' : !snapshot.gpus.length ? 'cpu_only' : 'insufficient';
  checks.push({ kind: 'vram', status: requirements.vram_bytes === 0 || eligible.length ? 'available'
    : gpuUnknown ? 'unknown' : 'insufficient', required_bytes: requirements.vram_bytes,
    gpu_ids: eligible.map((gpu) => gpu.id) });
  const destination = storage.get('destination'), temporary = storage.get('temporary');
  if (destination?.volume_id && destination.volume_id === temporary?.volume_id) {
    const combined = requirements.storage_bytes + requirements.temporary_bytes;
    if (!Number.isSafeInteger(combined)) throw new TypeError('Storage requirement exceeds safe range.');
    const free = destination.free_bytes === null || temporary.free_bytes === null ? null
      : Math.min(destination.free_bytes, temporary.free_bytes);
    check('shared_storage', free, combined);
  } else if (destination && temporary && (!destination.volume_id || !temporary.volume_id)) {
    // The same volume may be reported twice; require the combined amount conservatively.
    const combined = requirements.storage_bytes + requirements.temporary_bytes;
    if (!Number.isSafeInteger(combined)) throw new TypeError('Storage requirement exceeds safe range.');
    const free = destination.free_bytes === null || temporary.free_bytes === null ? null
      : Math.min(destination.free_bytes, temporary.free_bytes);
    check('unidentified_storage', free, combined);
  } else {
    check('destination', destination?.free_bytes, requirements.storage_bytes);
    check('temporary', temporary?.free_bytes, requirements.temporary_bytes);
  }
  const status = checks.some((item) => item.status === 'insufficient') ? 'insufficient'
    : checks.some((item) => item.status === 'unknown') ? 'unknown' : 'available';
  return { status, checks, gpu_state: gpuState, cpu_only: requirements.vram_bytes === 0,
    gpu_ids: eligible.map((gpu) => gpu.id), recheck_required: true };
}
