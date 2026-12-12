export async function isOsBackedSafeStorageAvailable({ safeStorage, platform } = {}) {
  if (!['win32', 'darwin', 'linux'].includes(platform)) return false;
  if (!safeStorage || typeof safeStorage.isAsyncEncryptionAvailable !== 'function') return false;
  try {
    if (!await safeStorage.isAsyncEncryptionAvailable()) return false;
    if (platform !== 'linux') return true;
    if (typeof safeStorage.getSelectedStorageBackend !== 'function') return false;
    const backend = safeStorage.getSelectedStorageBackend();
    return typeof backend === 'string' && !['basic_text', 'unknown'].includes(backend);
  } catch {
    return false;
  }
}
