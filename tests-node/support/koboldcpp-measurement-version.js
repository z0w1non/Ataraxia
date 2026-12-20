export async function readOwnedKoboldCppVersion(port, { fetchImpl = globalThis.fetch } = {}) {
  if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new TypeError('Invalid loopback port.');
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/api/extra/version`, {
      redirect: 'error', signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return '';
    const value = await response.json();
    return value?.result === 'KoboldCpp' && typeof value.version === 'string'
      && /^[0-9A-Za-z._+-]{1,64}$/u.test(value.version) ? value.version : '';
  } catch { return ''; }
}
