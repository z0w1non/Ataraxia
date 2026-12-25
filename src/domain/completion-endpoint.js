const endpointPathPattern = /^\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*$/;

export function resolveCompletionEndpoint(config) {
  if (config === null || typeof config !== 'object') throw new TypeError('Completion configuration is required.');
  if (typeof config.api_server !== 'string' || typeof config.generate_path !== 'string') {
    throw new TypeError('Completion server and endpoint path are required.');
  }
  let base;
  try { base = new URL(config.api_server); }
  catch { throw new TypeError('Completion server must be an absolute HTTP(S) URL.'); }
  if (!['http:', 'https:'].includes(base.protocol) || !base.hostname || base.username || base.password
      || base.search || base.hash) {
    throw new TypeError('Completion server must be an absolute HTTP(S) URL without credentials, query, or fragment.');
  }
  const endpoint = config.generate_path;
  if (!endpointPathPattern.test(endpoint) || endpoint.startsWith('//') || endpoint.split('/').some(part => part === '..')) {
    throw new TypeError('Completion endpoint contains unsupported characters or traversal segments.');
  }
  return new URL(endpoint, base).href;
}
