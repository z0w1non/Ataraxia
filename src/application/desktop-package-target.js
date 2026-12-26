// @ts-check
/** @param {{ platform: string, architecture: string, temporarySmoke: boolean }} target */
export function assertDesktopPackageTarget({ platform, architecture, temporarySmoke }) {
  if (typeof platform !== 'string' || typeof architecture !== 'string' || typeof temporarySmoke !== 'boolean') {
    throw new TypeError('Desktop packaging requires an explicit platform, architecture, and smoke mode.');
  }
  if (!temporarySmoke && (platform !== 'win32' || architecture !== 'x64')) {
    throw Object.assign(new Error('User-facing desktop distribution currently supports Windows x64 Ataraxia.exe only.'), {
      code: 'UNSUPPORTED_DISTRIBUTION_TARGET',
    });
  }
  return `${platform}-${architecture}`;
}
