// 公開に必要な条件を画面と起動処理で共有する。
export function getLanWebStartConditions({ address, interfaces, certificateSelected, keySelected, addresses, generatedCertificate }) {
  const missing = [];
  if (!address || !interfaces.some(item => item.address === address)) missing.push('LAN_ADDRESS_REQUIRED');
  if (!certificateSelected) missing.push('LAN_CERTIFICATE_REQUIRED');
  if (!keySelected) missing.push('LAN_KEY_REQUIRED');
  if (generatedCertificate?.address && generatedCertificate.address !== address) missing.push('LAN_CERTIFICATE_ADDRESS_MISMATCH');
  if (!addresses.some(item => item.enabled)) missing.push('LAN_ALLOWLIST_REQUIRED');
  return missing;
}

export const LAN_WEB_START_FAILURES = Object.freeze([
  'LAN_ADDRESS_REQUIRED', 'LAN_CERTIFICATE_REQUIRED', 'LAN_KEY_REQUIRED', 'LAN_ALLOWLIST_REQUIRED',
  'LAN_CERTIFICATE_ADDRESS_MISMATCH',
  'LAN_TLS_READ_FAILED', 'LAN_TLS_INVALID', 'LAN_PORT_IN_USE', 'LAN_BIND_FAILED', 'LAN_STORAGE_FAILED', 'LAN_START_FAILED',
]);

export function classifyLanWebStartFailure(error) {
  if (LAN_WEB_START_FAILURES.includes(error?.code)) return error.code;
  if (typeof error?.code === 'string' && /^(?:ERR_OSSL_|ERR_TLS_|ERR_CRYPTO_INVALID_KEY)/u.test(error.code)) return 'LAN_TLS_INVALID';
  if (error?.code === 'EADDRINUSE') return 'LAN_PORT_IN_USE';
  if (['EADDRNOTAVAIL', 'EACCES', 'EPERM'].includes(error?.code)) return 'LAN_BIND_FAILED';
  return 'LAN_START_FAILED';
}
