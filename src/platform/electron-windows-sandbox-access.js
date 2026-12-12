export function ensureElectronWindowsSandboxAccess({ platform = process.platform, electronDistPath, run } = {}) {
  if (platform !== 'win32') return false;
  return grantWindowsAppContainerAccess({ platform, directory: electronDistPath, rights: 'RX', run });
}

export function grantWindowsAppContainerAccess({ platform = process.platform, directory, rights = 'RX', run } = {}) {
  if (platform !== 'win32') return false;
  if (typeof directory !== 'string' || directory.trim() === '') {
    throw new TypeError('An AppContainer-accessible directory is required on Windows.');
  }
  if (!['RX', 'M'].includes(rights)) throw new TypeError('AppContainer ACL rights must be RX or M.');
  if (typeof run !== 'function') throw new TypeError('An ACL command runner is required on Windows.');

  for (const packageSid of ['S-1-15-2-1', 'S-1-15-2-2']) {
    const result = run('icacls.exe', [directory, '/grant', `*${packageSid}:(OI)(CI)(${rights})`]);
    if (result?.status !== 0) {
      const suffix = result?.error?.message ? `: ${result.error.message}` : '';
      throw new Error(`icacls.exe failed for ${packageSid} with exit code ${result?.status ?? 'unknown'}${suffix}`);
    }
  }
  return true;
}
