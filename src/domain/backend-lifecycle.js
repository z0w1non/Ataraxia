// @ts-check
/** @typedef {import('./backend-lifecycle-types.js').BackendMode} BackendMode */
/** @typedef {import('./backend-lifecycle-types.js').BackendCondition} BackendCondition */
/** @typedef {import('./backend-lifecycle-types.js').BackendDescriptor} BackendDescriptor */
/** @typedef {import('./backend-lifecycle-types.js').BackendInspection} BackendInspection */
// バックエンドの実行方式と資産の状態は OS のプロセス情報から分離する。
export const backendModes = Object.freeze(['managed', 'configured', 'external', 'remote']);
export const backendConditions = Object.freeze(['uninstalled', 'acquiring', 'installing', 'verifying',
  'available', 'update_available', 'corrupt', 'repair_required', 'insufficient_capacity',
  'incompatible', 'approval_required']);
export const backendStates = Object.freeze(['stopped', 'starting', 'waiting', 'generating',
  'stopping', 'failed', 'connected']);

/** @param {BackendDescriptor} value @returns {Readonly<BackendDescriptor>} */
export function validateBackendDescriptor(value) {
  if (!value || typeof value.id !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/u.test(value.id)
      || !backendModes.includes(value.mode) || !Array.isArray(value.capabilities)
      || value.capabilities.some((item) => typeof item !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/u.test(item))
      || new Set(value.capabilities).size !== value.capabilities.length
      || !(value.version === null || typeof value.version === 'string')
      || !(value.storageRef === null || typeof value.storageRef === 'string')) {
    throw new TypeError('Invalid backend descriptor.');
  }
  return Object.freeze({ id: value.id, mode: value.mode, capabilities: Object.freeze([...value.capabilities]),
    version: value.version, storageRef: value.storageRef });
}

/** @param {BackendInspection} value @returns {Readonly<BackendInspection>} */
export function validateBackendInspection(value) {
  /** @param {unknown} item */
  const validReference = (item) => item === undefined || item === null
    || (typeof item === 'string' && item.length > 0 && item.length <= 160 && !/[\r\n\0]/u.test(item));
  if (!value || !backendConditions.includes(value.condition) || !validReference(value.version)
      || !validReference(value.storageRef)) throw new TypeError('Invalid backend inspection.');
  return Object.freeze({ condition: value.condition,
    ...(value.version !== undefined ? { version: value.version } : {}),
    ...(value.storageRef !== undefined ? { storageRef: value.storageRef } : {}) });
}

/** @param {BackendMode} mode */
export function canLaunchBackend(mode) {
  return mode === 'managed' || mode === 'configured';
}

/** @param {BackendCondition | null} condition */
export function canStartBackend(condition) {
  // 更新可能な既存版は検証済みであることを inspect が保証する。
  return condition === 'available' || condition === 'update_available';
}
