// 所有中の HTTP 接続先と一致する生成だけを追跡する。
function matchesOwnedEndpoint(config, endpoint) {
  if (!endpoint || typeof endpoint.host !== 'string' || !/^[a-z\d.:[\]-]+$/iu.test(endpoint.host)
      || !Number.isSafeInteger(endpoint.port) || endpoint.port < 1 || endpoint.port > 65535) return false;
  let address, owned;
  try {
    address = new URL(config?.api_server);
    const host = endpoint.host.includes(':') && !endpoint.host.startsWith('[') ? `[${endpoint.host}]` : endpoint.host;
    owned = new URL(`http://${host}:${endpoint.port}`);
  } catch { return false; }
  return !address.username && !address.password && !address.search && !address.hash && address.origin === owned.origin;
}

export function createTrackedBackendCompletion({ sendCompletion, getBackend, assertAvailable = () => {} } = {}) {
  if (typeof sendCompletion !== 'function' || typeof getBackend !== 'function') {
    throw new TypeError('Completion and backend ports are required.');
  }
  return async function sendTrackedCompletion(config, request, options) {
    assertAvailable();
    const backend = getBackend();
    if (!backend || !matchesOwnedEndpoint(config, backend.getOwnedEndpoint())) return sendCompletion(config, request, options);
    const release = backend.beginGeneration();
    try { return await sendCompletion(config, request, options); }
    finally { release(); }
  };
}
