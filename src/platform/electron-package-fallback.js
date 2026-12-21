export function formatPackageTimestamp(date) {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) throw new TypeError('Invalid package date.');
  const pad = (number) => String(number).padStart(2, '0');
  return String(date.getFullYear()) + pad(date.getMonth() + 1) + pad(date.getDate())
    + pad(date.getHours()) + pad(date.getMinutes()) + '_' + pad(date.getSeconds());
}

export async function packageWithLockedOutputFallback({ enabled, packageStandard, packageSeparate }) {
  try { return await packageStandard(); }
  catch (error) {
    if (!enabled || error?.code !== 'EBUSY') throw error;
    return packageSeparate(error);
  }
}
