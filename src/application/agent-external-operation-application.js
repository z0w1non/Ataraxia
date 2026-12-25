// The registry and dispatcher are supplied by trusted composition, never by model output.
export function createAgentExternalOperationApplication({ permissions, hashText, resolve, dispatch } = {}) {
  if (['run', 'preflight'].some(key => typeof permissions?.[key] !== 'function')
      || [hashText, resolve, dispatch].some(port => typeof port !== 'function')) {
    throw new TypeError('External operation ports are required.');
  }
  function snapshotPayload(value) {
    const seen = new Set();
    const serialized = JSON.stringify(value, (_key, item) => {
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol' || typeof item === 'bigint'
          || (typeof item === 'number' && !Number.isFinite(item))) throw new TypeError('Invalid external payload.');
      if (item && typeof item === 'object') {
        if (seen.has(item) || ![Object.prototype, Array.prototype, null].includes(Object.getPrototypeOf(item))) {
          throw new TypeError('Invalid external payload.');
        }
        seen.add(item);
      }
      return item;
    });
    if (typeof serialized !== 'string') throw new TypeError('Invalid external payload.');
    return { value: JSON.parse(serialized), hash: hashText(serialized) };
  }
  return Object.freeze({
    async execute(context, input, { signal } = {}) {
      signal?.throwIfAborted();
      const { kind, server, tool } = input ?? {};
      if (!['fetch', 'api', 'mcp'].includes(kind) || typeof server !== 'string' || !server
          || (kind !== 'fetch' && (typeof tool !== 'string' || !tool))
          || (kind === 'fetch' && (tool !== undefined || input.payload !== undefined))) {
        throw new TypeError('Invalid external operation.');
      }
      const requestContext = structuredClone(context);
      const payload = kind === 'fetch' ? null : snapshotPayload(input.payload);
      const route = await resolve({ kind, server, tool });
      signal?.throwIfAborted();
      if (!route || (kind !== 'mcp' && (route.transport !== 'http' || typeof route.endpoint !== 'string'))
          || (kind === 'mcp' && !['http', 'stdio'].includes(route.transport))
          || (kind === 'mcp' && (route.transport === 'http' ? typeof route.endpoint !== 'string' : route.endpoint !== undefined))
          || (kind === 'fetch' && typeof route.dataType !== 'string')
          || (kind !== 'fetch' && route.endpoint !== undefined && typeof route.dataType !== 'string')) {
        throw new TypeError('Invalid external route.');
      }
      const endpoint = route.endpoint, dataType = route.dataType;
      // Bind approvals to the trusted route revision as well as the actual payload.
      const payloadHash = payload && hashText(JSON.stringify([route.revision ?? null, payload.hash]));
      const operations = kind === 'fetch' ? [{ operation: 'network.fetch', target: { endpoint, dataType } }]
        : [
          ...(kind === 'mcp' && route.transport === 'stdio' ? [
            { operation: 'process.start', target: { id: server, owner: 'mcp', payloadHash } },
            { operation: 'process.stop', target: { id: server, owner: 'mcp', payloadHash } },
          ] : []),
          ...(endpoint === undefined ? [] : [{ operation: 'network.send', target: { endpoint, dataType, payloadHash } }]),
          kind === 'api' ? { operation: 'api.call', target: { endpoint, server, tool, payloadHash } }
            : { operation: 'mcp.invoke', target: { server, tool, payloadHash } },
        ];
      const requests = operations.map(operation => ({ ...requestContext, ...operation }));
      for (const request of requests) await permissions.preflight(request);
      const run = (index, currentSignal) => index === requests.length
        ? dispatch({ kind, server, tool, endpoint, route: structuredClone(route),
          ...(payload ? { payload: payload.value } : {}), signal: currentSignal })
        : permissions.run(requests[index], nextSignal => run(index + 1, nextSignal), { signal: currentSignal });
      return run(0, signal);
    },
  });
}
