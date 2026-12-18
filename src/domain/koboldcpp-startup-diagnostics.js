export const koboldCppStartupStages = Object.freeze(['model_loading', 'backend_initialization', 'server_starting', 'api_ready']);

export function isKoboldCppStartupStage(value) {
  return koboldCppStartupStages.includes(value);
}

// 応答本文や接続先ホストを診断へ混入させない。
export function sanitizeKoboldCppReadinessProbes(probes) {
  if (!Array.isArray(probes)) return [];
  const routes = ['/api/extra/version', '/api/v1/model'];
  const outcomes = ['ready', 'http_error', 'invalid_response', 'timeout', 'connection_error', 'permission_denied'];
  return routes.flatMap((route) => {
    const probe = probes.find((entry) => entry?.route === route);
    if (!probe || !Number.isSafeInteger(probe.elapsedMs) || probe.elapsedMs < 0 || probe.elapsedMs > 180_000
        || !outcomes.includes(probe.outcome)) return [];
    const statusCode = Number.isSafeInteger(probe.statusCode) && probe.statusCode >= 100 && probe.statusCode <= 599
      ? probe.statusCode : null;
    return [{ route, elapsedMs: probe.elapsedMs, statusCode, outcome: probe.outcome }];
  });
}
